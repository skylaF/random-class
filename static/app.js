let currentFilename = '';
let currentColumn = '';
let seatingData = null;
let isSeatingMode = false;
let totalStudents = 0;
let isMixedMode = false;
let allColumns = [];

function validatePositiveInteger(value) {
    const num = parseInt(value);
    return !isNaN(num) && num > 0 && Number.isInteger(num);
}

function filterPositiveInteger(input) {
    let value = input.value;
    value = value.replace(/[^0-9]/g, '');
    if (value === '') {
        value = '1';
    }
    if (value === '0') {
        value = '1';
    }
    input.value = value;
    return parseInt(value);
}

function setupInputValidation(inputId) {
    const input = document.getElementById(inputId);
    input.addEventListener('input', () => {
        filterPositiveInteger(input);
    });
    input.addEventListener('change', () => {
        filterPositiveInteger(input);
    });
}

document.addEventListener('DOMContentLoaded', function() {
    initTabs();
    initRandomInteger();
    initRandomPick();
    initSeating();
    
    setupInputValidation('minValue');
    setupInputValidation('maxValue');
    setupInputValidation('seatRows');
    setupInputValidation('groupCount');

    // ========== 新增：启动心跳包（解决后台残留核心代码） ==========
    setInterval(() => {
        fetch('/api/heartbeat', { method: 'GET' }).catch(() => {});
    }, 2000); // 每2秒向后端报一次"我还活着"
});

function initTabs() {
    const tabBtns = document.querySelectorAll('.tab-btn');
    const tabContents = document.querySelectorAll('.tab-content');

    tabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const tabId = btn.dataset.tab;

            tabBtns.forEach(b => b.classList.remove('active'));
            tabContents.forEach(c => c.classList.remove('active'));

            btn.classList.add('active');
            document.getElementById(tabId).classList.add('active');

            if (tabId === 'seating') {
                isSeatingMode = true;
            } else {
                isSeatingMode = false;
            }
        });
    });
}

function initRandomInteger() {
    const generateBtn = document.getElementById('generateBtn');
    const resultDisplay = document.getElementById('integerResult');

    generateBtn.addEventListener('click', async () => {
        const minVal = parseInt(document.getElementById('minValue').value);
        const maxVal = parseInt(document.getElementById('maxValue').value);

        if (minVal > maxVal) {
            resultDisplay.innerHTML = '<div class="error">最小值不能大于最大值</div>';
            return;
        }

        try {
            const response = await fetch('/api/random-integer', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ min: minVal, max: maxVal })
            });

            const data = await response.json();

            if (response.ok) {
                resultDisplay.innerHTML = `<span class="result-value">${data.result}</span>`;
            } else {
                resultDisplay.innerHTML = `<div class="error">${data.error}</div>`;
            }
        } catch (error) {
            resultDisplay.innerHTML = `<div class="error">请求失败: ${error.message}</div>`;
        }
    });
}

function initRandomPick() {
    const uploadArea = document.getElementById('uploadArea');
    const fileInput = document.getElementById('fileInput');
    const fileInfo = document.getElementById('fileInfo');
    const pickBtn = document.getElementById('pickBtn');
    const resultDisplay = document.getElementById('pickResult');

    uploadArea.addEventListener('click', () => fileInput.click());

    uploadArea.addEventListener('dragover', (e) => {
        e.preventDefault();
        uploadArea.style.borderColor = '#667eea';
    });

    uploadArea.addEventListener('dragleave', () => {
        uploadArea.style.borderColor = '#ddd';
    });

    uploadArea.addEventListener('drop', (e) => {
        e.preventDefault();
        uploadArea.style.borderColor = '#ddd';
        const files = e.dataTransfer.files;
        if (files.length > 0) {
            handleFileUpload(files[0], 'pick');
        }
    });

    fileInput.addEventListener('change', (e) => {
        if (e.target.files.length > 0) {
            handleFileUpload(e.target.files[0], 'pick');
        }
    });

    pickBtn.addEventListener('click', async () => {
        if (!currentFilename || !currentColumn) return;

        try {
            const response = await fetch('/api/get-column-data', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ filename: currentFilename, column: currentColumn })
            });

            const data = await response.json();

            if (response.ok) {
                const pickResponse = await fetch('/api/random-pick', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ items: data.data })
                });

                const pickData = await pickResponse.json();

                if (pickResponse.ok) {
                    resultDisplay.innerHTML = `<span class="result-value">${pickData.result}</span>`;
                } else {
                    resultDisplay.innerHTML = `<div class="error">${pickData.error}</div>`;
                }
            } else {
                resultDisplay.innerHTML = `<div class="error">${data.error}</div>`;
            }
        } catch (error) {
            resultDisplay.innerHTML = `<div class="error">请求失败: ${error.message}</div>`;
        }
    });
}

function initSeating() {
    const uploadArea = document.getElementById('seatingUploadArea');
    const fileInput = document.getElementById('seatingFileInput');
    const fileInfo = document.getElementById('seatingFileInfo');
    const seatingSettings = document.getElementById('seatingSettings');
    const generateSeatingBtn = document.getElementById('generateSeatingBtn');
    const exportExcelBtn = document.getElementById('exportExcelBtn');
    const groupCountInput = document.getElementById('groupCount');
    const groupColumnsDiv = document.getElementById('groupColumns');
    const groupInputsDiv = document.querySelector('.group-inputs');

    groupCountInput.addEventListener('input', () => {
        filterPositiveInteger(groupCountInput);
        updateGroupInputs();
    });
    groupCountInput.addEventListener('change', () => {
        filterPositiveInteger(groupCountInput);
        updateGroupInputs();
    });

    function updateGroupInputs() {
        const groupCount = parseInt(groupCountInput.value) || 1;
        groupInputsDiv.innerHTML = '';
        
        for (let i = 1; i <= groupCount; i++) {
            const div = document.createElement('div');
            div.className = 'group-input-item';
            div.innerHTML = `
                <label>第${i}组</label>
                <input type="number" class="group-col-input" value="${i === 1 ? 3 : 3}" min="1" max="20">
            `;
            const input = div.querySelector('input');
            input.addEventListener('input', () => {
                filterPositiveInteger(input);
            });
            input.addEventListener('change', () => {
                filterPositiveInteger(input);
            });
            groupInputsDiv.appendChild(div);
        }
        
        groupColumnsDiv.style.display = groupCount >= 1 ? 'block' : 'none';
    }

    uploadArea.addEventListener('click', () => fileInput.click());

    uploadArea.addEventListener('dragover', (e) => {
        e.preventDefault();
        uploadArea.style.borderColor = '#667eea';
    });

    uploadArea.addEventListener('dragleave', () => {
        uploadArea.style.borderColor = '#ddd';
    });

    uploadArea.addEventListener('drop', (e) => {
        e.preventDefault();
        uploadArea.style.borderColor = '#ddd';
        const files = e.dataTransfer.files;
        if (files.length > 0) {
            handleFileUpload(files[0], 'seating');
        }
    });

    fileInput.addEventListener('change', (e) => {
        if (e.target.files.length > 0) {
            handleFileUpload(e.target.files[0], 'seating');
        }
    });

    generateSeatingBtn.addEventListener('click', async () => {
        if (!currentFilename || !currentColumn) return;

        const groupColsInputs = document.querySelectorAll('.group-col-input');
        const groupCols = [];
        
        groupColsInputs.forEach((input) => {
            groupCols.push(parseInt(input.value));
        });

        const requestData = {
            filename: currentFilename,
            column: currentColumn,
            group_cols: groupCols,
            total_students: totalStudents,
            mixed_mode: isMixedMode
        };

        try {
            const response = await fetch('/api/generate-seating', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(requestData)
            });

            const data = await response.json();

            if (response.ok) {
                seatingData = data;
                renderSeatingTable(data);
                document.getElementById('exportButtons').style.display = 'flex';
            } else {
                alert('生成座位表失败: ' + data.error);
            }
        } catch (error) {
            alert('请求失败: ' + error.message);
        }
    });

    exportExcelBtn.addEventListener('click', async () => {
        if (!seatingData) return;

        try {
            const response = await fetch('/api/export-excel', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    seating: seatingData.seating,
                    rows: seatingData.rows,
                    cols: seatingData.cols,
                    group_cols: seatingData.group_cols
                })
            });

            const blob = await response.blob();
            downloadFile(blob, '座位表.xlsx');
        } catch (error) {
            alert('导出失败: ' + error.message);
        }
    });
}

async function handleFileUpload(file, mode) {
    const formData = new FormData();
    formData.append('file', file);

    try {
        const response = await fetch('/api/upload-file', {
            method: 'POST',
            body: formData
        });

        const data = await response.json();

        if (response.ok) {
            currentFilename = data.filename;
            totalStudents = data.row_count;
            allColumns = data.columns;

            if (mode === 'pick') {
                document.getElementById('fileInfo').innerHTML = `
                    <div class="filename">✓ ${data.filename}</div>
                    <div class="row-count">共 ${data.row_count} 条数据</div>
                `;
                document.getElementById('fileInfo').classList.add('show');
                document.getElementById('pickBtn').disabled = false;
            } else {
                document.getElementById('seatingFileInfo').innerHTML = `
                    <div class="filename">✓ ${data.filename}</div>
                    <div class="row-count">共 ${data.row_count} 条数据</div>
                `;
                document.getElementById('seatingFileInfo').classList.add('show');
                document.getElementById('seatingSettings').style.display = 'block';
            }

            showColumnSelectModal(data.columns, mode);
        } else {
            alert('上传失败: ' + data.error);
        }
    } catch (error) {
        alert('请求失败: ' + error.message);
    }
}

function showColumnSelectModal(columns, mode) {
    const modal = document.getElementById('columnSelectModal');
    const columnList = document.getElementById('columnList');
    const confirmBtn = document.getElementById('confirmColumnBtn');
    const cancelBtn = document.getElementById('cancelColumnBtn');

    columnList.innerHTML = '';
    let selectedColumn = null;

    columns.forEach(col => {
        const item = document.createElement('div');
        item.className = 'column-item';
        item.textContent = col;
        item.addEventListener('click', () => {
            document.querySelectorAll('.column-item').forEach(i => i.classList.remove('selected'));
            item.classList.add('selected');
            selectedColumn = col;
        });
        columnList.appendChild(item);
    });

    modal.classList.add('show');

    const handleConfirm = () => {
        if (selectedColumn) {
            currentColumn = selectedColumn;
            modal.classList.remove('show');

            if (mode === 'seating') {
                document.getElementById('seatingSettings').style.display = 'block';
                initGenderMode();
            }

            cleanup();
        } else {
            alert('请选择一列');
        }
    };

    const handleCancel = () => {
        modal.classList.remove('show');
        cleanup();
    };

    const cleanup = () => {
        confirmBtn.removeEventListener('click', handleConfirm);
        cancelBtn.removeEventListener('click', handleCancel);
    };

    confirmBtn.addEventListener('click', handleConfirm);
    cancelBtn.addEventListener('click', handleCancel);
}

function initGenderMode() {
    const genderModeDiv = document.getElementById('genderMode');
    const genderModeSwitch = document.getElementById('genderModeSwitch');
    const genderModeValue = document.getElementById('genderModeValue');
    const genderHint = document.getElementById('genderHint');

    genderModeDiv.style.display = 'block';
    genderModeSwitch.checked = isMixedMode;
    
    if (isMixedMode) {
        genderModeValue.textContent = '混合模式';
        genderHint.style.display = 'none';
    } else {
        genderModeValue.textContent = '单一模式';
        genderHint.style.display = 'block';
    }

    genderModeSwitch.addEventListener('change', () => {
        isMixedMode = genderModeSwitch.checked;
        if (isMixedMode) {
            genderModeValue.textContent = '混合模式';
            genderHint.style.display = 'none';
        } else {
            genderModeValue.textContent = '单一模式';
            genderHint.style.display = 'block';
        }
    });
}

function renderSeatingTable(data) {
    const container = document.getElementById('seatingResult');
    const rows = data.rows;
    const cols = data.cols;
    const groupCols = data.group_cols || [];

    let colIndex = 1;
    let html = '<table class="seating-table"><thead><tr><th></th>';

    groupCols.forEach((gCols, gIndex) => {
        for (let c = 1; c <= gCols; c++) {
            html += `<th>第${colIndex}列</th>`;
            colIndex++;
        }
        if (gIndex < groupCols.length - 1) {
            html += '<th class="aisle">走道</th>';
            colIndex++;
        }
    });

    html += '</tr></thead><tbody>';

    for (let r = 1; r <= rows; r++) {
        html += `<tr><td class="row-label">第${r}排</td>`;
        
        let currentCol = 1;
        groupCols.forEach((gCols, gIndex) => {
            for (let c = 1; c <= gCols; c++) {
                const seat = data.seating.find(s => s.row === r && s.col === currentCol);
                html += `<td>${seat ? seat.name : ''}</td>`;
                currentCol++;
            }
            if (gIndex < groupCols.length - 1) {
                html += '<td class="aisle"></td>';
                currentCol++;
            }
        });
        
        html += '</tr>';
    }

    html += '</tbody></table>';
    container.innerHTML = html;
}

function downloadFile(blob, filename) {
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
}
