from flask import Flask, request, jsonify, send_file, render_template
from flask_cors import CORS
import pandas as pd
import random
import io
import os
import sys
import threading
import time
import webbrowser
import atexit
import signal
from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Side, PatternFill

# 核心路径处理：兼容开发环境和打包环境
def get_base_path():
    # 打包后：sys._MEIPASS 是PyInstaller解压的临时目录
    # 开发时：os.path.abspath(".") 是当前代码所在目录
    if hasattr(sys, '_MEIPASS'):
        return sys._MEIPASS
    return os.path.abspath(".")

base_path = get_base_path()

# 心跳检测配置
last_heartbeat = time.time()
HEARTBEAT_TIMEOUT = 50  # 5秒没收到心跳就自动退出

# 静态文件路径（打包进exe）
template_folder = os.path.join(base_path, 'templates')
static_folder = os.path.join(base_path, 'static')

# 数据文件夹（在exe所在目录创建，不打包进exe）
# 这样用户上传的文件和导出的文件会保存在exe旁边，方便查找
exe_dir = os.path.dirname(sys.executable) if hasattr(sys, '_MEIPASS') else os.path.abspath(".")
DATA_FOLDER = os.path.join(exe_dir, 'uploads')
EXPORT_FOLDER = os.path.join(exe_dir, 'exports')

os.makedirs(DATA_FOLDER, exist_ok=True)
os.makedirs(EXPORT_FOLDER, exist_ok=True)

app = Flask(__name__, template_folder=template_folder, static_folder=static_folder)
CORS(app)

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/heartbeat', methods=['GET'])
def heartbeat():
    global last_heartbeat
    last_heartbeat = time.time()
    return jsonify({"status": "ok"})

@app.route('/api/random-integer', methods=['POST'])
def random_integer():
    data = request.json
    min_val = int(data.get('min', 1))
    max_val = int(data.get('max', 100))

    if min_val > max_val:
        return jsonify({'error': '最小值不能大于最大值'}), 400

    if min_val <= 0 or max_val <= 0:
        return jsonify({'error': '数值必须是正整数'}), 400

    result = random.randint(min_val, max_val)
    return jsonify({'result': result})


@app.route('/api/upload-file', methods=['POST'])
def upload_file():
    if 'file' not in request.files:
        return jsonify({'error': '没有文件'}), 400

    file = request.files['file']
    if file.filename == '':
        return jsonify({'error': '文件名为空'}), 400

    filename = file.filename
    filepath = os.path.join(DATA_FOLDER, filename)
    file.save(filepath)

    try:
        if filename.endswith('.csv'):
            df = pd.read_csv(filepath)
        elif filename.endswith(('.xlsx', '.xls')):
            df = pd.read_excel(filepath)

        columns = df.columns.tolist()
        return jsonify({
            'columns': columns,
            'filename': filename,
            'row_count': len(df)
        })
    except Exception as e:
        return jsonify({'error': f'读取文件失败: {str(e)}'}), 500


@app.route('/api/get-column-data', methods=['POST'])
def get_column_data():
    data = request.json
    filename = data.get('filename')
    column_name = data.get('column')

    filepath = os.path.join(DATA_FOLDER, filename)

    try:
        if filename.endswith('.csv'):
            df = pd.read_csv(filepath)
        elif filename.endswith(('.xlsx', '.xls')):
            df = pd.read_excel(filepath)

        column_data = df[column_name].tolist()
        return jsonify({'data': column_data})
    except Exception as e:
        return jsonify({'error': f'读取列数据失败: {str(e)}'}), 500


@app.route('/api/random-pick', methods=['POST'])
def random_pick():
    data = request.json
    items = data.get('items', [])

    if not items:
        return jsonify({'error': '没有数据'}), 400

    result = random.choice(items)
    return jsonify({'result': result})


@app.route('/api/generate-seating', methods=['POST'])
def generate_seating():
    data = request.json
    filename = data.get('filename')
    column_name = data.get('column')
    group_cols = data.get('group_cols', [3, 3])
    total_students = data.get('total_students', 0)
    mixed_mode = data.get('mixed_mode', False)
    gender_column = data.get('gender_column', '')

    if not group_cols or len(group_cols) == 0:
        return jsonify({'error': '请至少设置一个组'}), 400
    
    for cols in group_cols:
        if cols <= 0:
            return jsonify({'error': '每组列数必须大于0'}), 400

    filepath = os.path.join(DATA_FOLDER, filename)

    try:
        if filename.endswith('.csv'):
            df = pd.read_csv(filepath)
        elif filename.endswith(('.xlsx', '.xls')):
            df = pd.read_excel(filepath)

        items = df[column_name].tolist()
        
        gender_cols = [col for col in df.columns if any(keyword in col for keyword in ['性别', 'sex', 'gender'])]
        has_gender = len(gender_cols) > 0
        
        if not mixed_mode and has_gender:
            gender_column = gender_cols[0]
            genders = df[gender_column].tolist()
            students = list(zip(items, genders))
            male_students = [s[0] for s in students if str(s[1]).strip() in ['男', 'male', 'Male', 'M', 'm']]
            female_students = [s[0] for s in students if str(s[1]).strip() in ['女', 'female', 'Female', 'F', 'f']]
            other_students = [s[0] for s in students if str(s[1]).strip() not in ['男', 'male', 'Male', 'M', 'm', '女', 'female', 'Female', 'F', 'f']]
            
            random.shuffle(male_students)
            random.shuffle(female_students)
            random.shuffle(other_students)
            
            seats_per_row = sum(group_cols)
            total_cols = sum(group_cols) + (len(group_cols) - 1)
            
            m_idx = 0
            f_idx = 0
            o_idx = 0
            
            seating_data = []
            row = 1
            
            while m_idx < len(male_students) or f_idx < len(female_students) or o_idx < len(other_students):
                col_offset = 0
                
                group_genders = ['male', 'female'] * (len(group_cols) // 2)
                if len(group_cols) % 2 == 1:
                    group_genders.append(random.choice(['male', 'female']))
                random.shuffle(group_genders)
                
                for g_idx, g_cols in enumerate(group_cols):
                    target_gender = group_genders[g_idx % len(group_genders)]
                    
                    for c in range(g_cols):
                        actual_col = col_offset + c + 1
                        item = ''
                        
                        if target_gender == 'male':
                            if m_idx < len(male_students):
                                item = male_students[m_idx]
                                m_idx += 1
                            elif f_idx < len(female_students):
                                item = female_students[f_idx]
                                f_idx += 1
                            elif o_idx < len(other_students):
                                item = other_students[o_idx]
                                o_idx += 1
                        else:
                            if f_idx < len(female_students):
                                item = female_students[f_idx]
                                f_idx += 1
                            elif m_idx < len(male_students):
                                item = male_students[m_idx]
                                m_idx += 1
                            elif o_idx < len(other_students):
                                item = other_students[o_idx]
                                o_idx += 1
                        
                        seating_data.append({
                            'row': row,
                            'col': actual_col,
                            'name': item
                        })
                    
                    col_offset += g_cols + 1
                
                row += 1
            
            rows_needed = row - 1
        else:
            random.shuffle(items)

            seats_per_row = sum(group_cols)
            rows_needed = (len(items) + seats_per_row - 1) // seats_per_row

            total_cols = sum(group_cols) + (len(group_cols) - 1)
            seating_data = []

            item_index = 0
            for r in range(rows_needed):
                col_offset = 0
                for g_idx, g_cols in enumerate(group_cols):
                    for c in range(g_cols):
                        actual_col = col_offset + c + 1
                        item = items[item_index] if item_index < len(items) else ''
                        seating_data.append({
                            'row': r + 1,
                            'col': actual_col,
                            'name': item
                        })
                        item_index += 1
                    col_offset += g_cols + 1

        return jsonify({
            'seating': seating_data,
            'rows': rows_needed,
            'cols': total_cols,
            'group_cols': group_cols
        })
    except Exception as e:
        return jsonify({'error': f'生成座位表失败: {str(e)}'}), 500


@app.route('/api/export-excel', methods=['POST'])
def export_excel():
    data = request.json
    seating = data.get('seating', [])
    rows = data.get('rows', 5)
    cols = data.get('cols', 6)
    group_cols = data.get('group_cols', [3, 3])

    try:
        wb = Workbook()
        ws = wb.active
        ws.title = "座位表"

        thin_border = Border(
            left=Side(style='thin'),
            right=Side(style='thin'),
            top=Side(style='thin'),
            bottom=Side(style='thin')
        )

        header_fill = PatternFill(start_color='CCE5FF', end_color='CCE5FF', fill_type='solid')
        aisle_fill = PatternFill(start_color='F5F5F5', end_color='F5F5F5', fill_type='solid')
        header_alignment = Alignment(horizontal='center', vertical='center')

        col_index = 1
        for g_idx, g_cols in enumerate(group_cols):
            for c in range(g_cols):
                cell = ws.cell(row=1, column=col_index)
                cell.value = f'第{col_index}列'
                cell.border = thin_border
                cell.fill = header_fill
                cell.alignment = header_alignment
                col_index += 1
            if g_idx < len(group_cols) - 1:
                cell = ws.cell(row=1, column=col_index)
                cell.value = '走道'
                cell.border = thin_border
                cell.fill = aisle_fill
                cell.alignment = header_alignment
                col_index += 1

        for item in seating:
            row = item['row'] + 1
            col = item['col']
            cell = ws.cell(row=row, column=col)
            cell.value = item['name']
            cell.border = thin_border
            cell.alignment = header_alignment

        for g_idx, g_cols in enumerate(group_cols):
            for r in range(rows + 1):
                col = sum(group_cols[:g_idx]) + g_cols + g_idx + 1
                if col <= cols:
                    cell = ws.cell(row=r + 1, column=col)
                    cell.fill = aisle_fill

        for row in range(1, rows + 2):
            ws.row_dimensions[row].height = 30

        for col in range(1, cols + 1):
            ws.column_dimensions[chr(64 + col)].width = 12

        output = io.BytesIO()
        wb.save(output)
        output.seek(0)

        return send_file(
            output,
            mimetype='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            as_attachment=True,
            download_name='座位表.xlsx'
        )
    except Exception as e:
        return jsonify({'error': f'导出Excel失败: {str(e)}'}), 500

def heartbeat_checker():
    """后台线程：定期检查心跳，超时自动退出"""
    global last_heartbeat
    while True:
        time.sleep(1)
        
        temp = time.time() - last_heartbeat
        print(str(temp)+"\n\n")
        if temp > HEARTBEAT_TIMEOUT:
            print("\n检测到浏览器已关闭，正在自动退出程序...")
            os._exit(0)

def open_browser(port):
    """等待服务器启动后自动打开浏览器"""
    time.sleep(1.2)  # 给服务器足够的启动时间
    webbrowser.open_new(f'http://127.0.0.1:{port}')

def cleanup():
    """程序退出时的清理函数"""
    print("\n正在关闭服务器...")
    sys.exit(0)


if __name__ == '__main__':
    import socket
    
    def find_available_port(start_port=5000, max_attempts=10):
        for port in range(start_port, start_port + max_attempts):
            try:
                sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
                sock.bind(('0.0.0.0', port))
                sock.close()
                return port
            except OSError:
                continue
        return None
    
    port = find_available_port()
    
    if port is None:
        print('错误：无法找到可用端口（5000-5009均被占用）')
        print('请关闭占用端口的程序后重试')
        input('按回车键退出...')
        sys.exit(1)
    
    # 注册退出钩子
    atexit.register(cleanup)
    signal.signal(signal.SIGTERM, lambda signum, frame: cleanup())
    signal.signal(signal.SIGINT, lambda signum, frame: cleanup())
    
    # 启动浏览器线程
    threading.Thread(target=open_browser, args=(port,), daemon=True).start()
    
    print('=' * 50)
    print('随机课堂工具已启动！')
    print(f'请在浏览器中打开: http://127.0.0.1:{port}')
    print('按 Ctrl+C 停止服务器')
    if port != 5000:
        print(f'注意：端口5000已被占用，自动使用端口{port}')
    print('=' * 50)
    
    # 启动心跳检查线程（必须在app.run()之前）
    threading.Thread(target=heartbeat_checker, daemon=True).start()

    # 必须关闭debug模式！打包后开启debug会导致严重问题
    app.run(debug=False, port=port, host='127.0.0.1', use_reloader=False)
