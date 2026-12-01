
var adminPassword = '';
var allRows = [];
var allRoster = [];
var rosterPreview = [];
var currentReviewIndex = -1;
var clearedSupervisor = false;
var supervisorPad = null;

function byId(id) {
    return document.getElementById(id);
}

function configured() {
    return window.RTW_CONFIG &&
        RTW_CONFIG.appsScriptUrl &&
        RTW_CONFIG.appsScriptUrl.indexOf('PASTE_') !== 0;
}

function jsonpGet(params, onSuccess, onError) {
    if (!configured()) {
        onError();
        return;
    }
    var query = [];
    for (var key in params) {
        if (Object.prototype.hasOwnProperty.call(params, key)) {
            query.push(encodeURIComponent(key) + '=' + encodeURIComponent(params[key]));
        }
    }
    var callback = 'rtwAdmin_' + new Date().getTime() + '_' + Math.floor(Math.random() * 100000);
    query.push('callback=' + encodeURIComponent(callback));
    query.push('_=' + new Date().getTime());
    var script = document.createElement('script');
    var timer = null;
    var finished = false;
    function cleanup() {
        if (timer) clearTimeout(timer);
        if (script.parentNode) script.parentNode.removeChild(script);
        try { delete window[callback]; } catch (err) { window[callback] = null; }
    }
    window[callback] = function (data) {
        if (finished) return;
        finished = true;
        cleanup();
        onSuccess(data || {});
    };
    script.onerror = function () {
        if (finished) return;
        finished = true;
        cleanup();
        onError();
    };
    timer = setTimeout(function () {
        if (finished) return;
        finished = true;
        cleanup();
        onError();
    }, 25000);
    script.src = RTW_CONFIG.appsScriptUrl + '?' + query.join('&');
    document.body.appendChild(script);
}

function postPayload(payload, onDone) {
    if (!configured()) {
        onDone(false);
        return;
    }
    function xhrFallback() {
        try {
            var xhr = new XMLHttpRequest();
            xhr.open('POST', RTW_CONFIG.appsScriptUrl, true);
            xhr.setRequestHeader('Content-Type', 'text/plain;charset=utf-8');
            xhr.onreadystatechange = function () {
                if (xhr.readyState === 4) onDone(xhr.status === 200);
            };
            xhr.onerror = function () { onDone(false); };
            xhr.send(JSON.stringify(payload));
        } catch (err) {
            onDone(false);
        }
    }
    if (window.fetch) {
        fetch(RTW_CONFIG.appsScriptUrl, {
            method: 'POST',
            mode: 'no-cors',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify(payload)
        }).then(function () {
            onDone(true);
        }).catch(xhrFallback);
    } else {
        xhrFallback();
    }
}

function setStatus(text) {
    byId('status').textContent = text || '';
}

function setRosterStatus(text) {
    byId('rosterStatus').textContent = text || '';
}

function setTableStatus(text) {
    byId('tableStatus').textContent = text || '';
}

function personalLink(row) {
    var base = window.location.href.split('?')[0].replace('admin.html', 'index.html');
    return base + '?sid=' + encodeURIComponent(row[3] || '') + '&v=20261201b';
}

function displayDate(value) {
    return RTW.formatDate(value) || '';
}

function yesLabel(value) {
    var text = String(value || '').toLowerCase();
    if (text === 'yes' || text === 'mc attached' || text === 'mc_attached') return 'Yes';
    if (text === 'no') return 'No';
    return value || '';
}

function signatureCell(source) {
    var src = String(source || '');
    return src.indexOf('data:image') === 0
        ? '<img class="thumb" src="' + src + '" alt="Signature">'
        : '';
}

function reviewedValue(row) {
    return String(row[16] || '').trim() ? 'Reviewed' : 'Not reviewed';
}

function renderRows() {
    var html = '';
    allRows.forEach(function (row, index) {
        html += '<tr>' +
            '<td>' + RTW.escapeHtml(row[0]) + '</td>' +
            '<td>' + RTW.escapeHtml(row[1]) + '</td>' +
            '<td>' + RTW.escapeHtml(row[2]) + '</td>' +
            '<td>' + RTW.escapeHtml(row[3]) + '</td>' +
            '<td>' + RTW.escapeHtml(displayDate(row[4])) + '</td>' +
            '<td>' + RTW.escapeHtml(displayDate(row[5])) + '</td>' +
            '<td>' + RTW.escapeHtml(yesLabel(row[6])) + '</td>' +
            '<td>' + RTW.escapeHtml(row[7]) +
            (String(row[11] || '') ? '<br><a href="' + RTW.escapeHtml(row[11]) + '" target="_blank" rel="noopener">View MC</a>' : '') + '</td>' +
            '<td>' + RTW.escapeHtml(row[8]) + '</td>' +
            '<td>' + signatureCell(row[10]) + '</td>' +
            '<td>' + RTW.escapeHtml(reviewedValue(row)) + '</td>' +
            '<td><button type="button" class="btn-review" data-index="' + index + '">Review / Sign</button></td>' +
            '<td><button type="button" class="btn-delete" data-index="' + index + '">Delete</button></td>' +
            '</tr>';
    });
    byId('rows').innerHTML = html;
    byId('count').textContent = allRows.length + ' submission(s)';
}

function renderRoster() {
    var html = '';
    allRoster.forEach(function (row, index) {
        var link = personalLink(row);
        html += '<tr>' +
            '<td>' + RTW.escapeHtml(row[0]) + '</td>' +
            '<td>' + RTW.escapeHtml(row[1]) + '</td>' +
            '<td>' + RTW.escapeHtml(row[2]) + '</td>' +
            '<td><input class="link-input" readonly value="' + RTW.escapeHtml(link) + '"></td>' +
            '<td><button type="button" class="btn-copy" data-index="' + index + '">Copy</button></td>' +
            '<td><button type="button" class="btn-wa" data-index="' + index + '">WhatsApp</button></td>' +
            '<td><button type="button" class="btn-open" data-index="' + index + '">Open</button></td>' +
            '</tr>';
    });
    byId('rosterRows').innerHTML = html;
}

function handleRows(data) {
    if (!data.ok) {
        setStatus(data.error || 'Access denied.');
        return;
    }
    allRows = data.rows || [];
    adminPassword = byId('password').value || adminPassword;
    storeSharedPassword(adminPassword);
    renderRows();
    setStatus('');
    setTableStatus('');
    byId('loginBox').classList.add('hidden');
    byId('rosterPanel').classList.remove('hidden');
    byId('actions').classList.remove('hidden');
    loadRoster();
}

function handleRoster(data) {
    if (!data.ok) {
        setRosterStatus(data.error || 'Access denied.');
        return;
    }
    allRoster = data.rows || [];
    renderRoster();
    setRosterStatus(allRoster.length + ' staff member(s) loaded.');
}

function loadRows() {
    var password = byId('password').value || adminPassword;
    if (!password) {
        setStatus('Enter the admin password.');
        return;
    }
    setStatus('Loading submissions...');
    jsonpGet({ action: 'list', password: password }, handleRows, function () {
        setStatus('Could not reach the server. Check config.js and your connection.');
    });
}

function loadRoster() {
    var password = byId('password').value || adminPassword;
    if (!password) return;
    setRosterStatus('Loading roster...');
    jsonpGet({ action: 'roster', password: password }, handleRoster, function () {
        setRosterStatus('Could not load the roster.');
    });
}

function refreshAll() {
    setStatus('Refreshing...');
    loadRows();
    setTableStatus('Refreshed.');
}

function normalizeHeader(value) {
    return String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function parseRosterRows(rows) {
    var staffCol = -1;
    var nameCol = -1;
    var shiftCol = -1;
    var headerIndex = -1;
    var limit = Math.min(rows.length, 10);
    for (var r = 0; r < limit; r++) {
        var source = rows[r] || [];
        var cells = [];
        for (var c = 0; c < source.length; c++) cells.push(normalizeHeader(source[c]));
        for (var i = 0; i < cells.length; i++) {
            if (staffCol < 0 && (cells[i] === 'staffno' || cells[i] === 'staff' || cells[i] === 'staffnumber')) staffCol = i;
            if (nameCol < 0 && (cells[i] === 'name' || cells[i] === 'staffname' || cells[i] === 'employeename' || cells[i] === 'fullname')) nameCol = i;
            if (shiftCol < 0 && cells[i] === 'shift') shiftCol = i;
        }
        if (staffCol >= 0 || nameCol >= 0 || shiftCol >= 0) {
            headerIndex = r;
            break;
        }
    }
    if (headerIndex < 0) {
        headerIndex = 0;
        staffCol = 0;
        nameCol = 1;
        shiftCol = 2;
    }
    var output = [];
    for (var rowIndex = headerIndex + 1; rowIndex < rows.length; rowIndex++) {
        var row = rows[rowIndex] || [];
        var staff = staffCol >= 0 ? String(row[staffCol] || '').trim() : '';
        var name = nameCol >= 0 ? String(row[nameCol] || '').trim() : '';
        var shift = shiftCol >= 0 ? String(row[shiftCol] || '').trim() : '';
        if (staff) {
            output.push({ staff: staff, name: name, shift: shift });
        }
    }
    return output;
}

function handleRosterFile(event) {
    var file = event.target.files && event.target.files[0];
    if (!file) return;
    if (!window.XLSX) {
        setRosterStatus('Excel reader is unavailable.');
        return;
    }
    var reader = new FileReader();
    reader.onload = function (e) {
        try {
            var data = new Uint8Array(e.target.result);
            var workbook = XLSX.read(data, { type: 'array' });
            var sheet = workbook.Sheets[workbook.SheetNames[0]];
            var rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
            rosterPreview = parseRosterRows(rows);
            setRosterStatus(rosterPreview.length + ' staff member(s) found. Click Upload roster.');
        } catch (err) {
            rosterPreview = [];
            setRosterStatus('Could not read the Excel file.');
        }
    };
    reader.readAsArrayBuffer(file);
}

function uploadRoster() {
    if (rosterPreview.length === 0) {
        setRosterStatus('Choose an Excel file first.');
        return;
    }
    var password = byId('password').value || adminPassword;
    if (!password) {
        setRosterStatus('Enter the admin password first.');
        return;
    }
    setRosterStatus('Uploading roster...');
    postPayload({ action: 'uploadRoster', password: password, rows: rosterPreview }, function (ok) {
        if (!ok) {
            setRosterStatus('Could not upload the roster. Check your connection.');
            return;
        }
        setRosterStatus(rosterPreview.length + ' staff member(s) uploaded. Loading roster...');
        setTimeout(loadRoster, 1200);
    });
}

function parseStaffNumbers() {
    var text = byId('staff-numbers').value || '';
    var parts = text.split(/[\n\r,;]+/);
    var output = [];
    var seen = {};
    for (var i = 0; i < parts.length; i++) {
        var value = String(parts[i] || '').trim();
        if (!value) continue;
        if (seen[value]) continue;
        seen[value] = true;
        output.push(value);
    }
    return output;
}

function createLinks() {
    var staff = parseStaffNumbers();
    if (staff.length === 0) {
        setRosterStatus('Enter at least one staff number.');
        return;
    }
    var password = byId('password').value || adminPassword;
    if (!password) {
        setRosterStatus('Enter the admin password first.');
        return;
    }
    setRosterStatus('Creating ' + staff.length + ' personal link(s)...');
    postPayload({ action: 'addStaff', password: password, staff: staff }, function (ok) {
        if (!ok) {
            setRosterStatus('Could not create the links. Check your connection.');
            return;
        }
        setRosterStatus(staff.length + ' staff number(s) sent. Loading links...');
        setTimeout(loadRoster, 1200);
    });
}

function copyText(text) {
    function fallback() {
        var temp = document.createElement('textarea');
        temp.value = text;
        temp.style.position = 'fixed';
        temp.style.left = '-9999px';
        document.body.appendChild(temp);
        temp.select();
        var copied = false;
        try {
            copied = document.execCommand('copy');
        } catch (err) {
            copied = false;
        }
        temp.remove();
        setRosterStatus(copied ? 'Link copied.' : 'Could not copy the link.');
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () {
            setRosterStatus('Link copied.');
        }).catch(fallback);
        return;
    }
    fallback();
}

function whatsappLink(row) {
    var link = personalLink(row);
    var name = String(row[1] || '').trim();
    var message = (name ? 'Hello ' + name + ',\n\n' : 'Hello,\n\n') +
        'Please complete your Return to Work Form using this personal link:\n' +
        link + '\n\nThank you.';
    return 'https://wa.me/?text=' + encodeURIComponent(message);
}

function findButton(target, className, root) {
    while (target && target !== root) {
        if (String(target.className || '').indexOf(className) > -1) return target;
        target = target.parentNode;
    }
    return null;
}

function openReview(index) {
    if (index < 0 || index >= allRows.length) return;
    currentReviewIndex = index;
    clearedSupervisor = false;
    var row = allRows[index];
    var html = '';
    var fields = [
        ['Name', 1], ['Staff No.', 2], ['Shift', 3], ['Date', 4],
        ['Date of absence', 5], ['Staff notified before shift', 6],
        ['Medical certificate provided', 7], ['Clinic / hospital', 8],
        ['Staff explanation', 9]
    ];
    fields.forEach(function (field) {
        var value = row[field[1]];
        if (field[1] === 4 || field[1] === 5) value = displayDate(value);
        html += '<div class="review-label">' + RTW.escapeHtml(field[0]) + '</div>' +
            '<div class="review-value">' + RTW.escapeHtml(value) + '</div>';
    });
    html += '<div class="review-label">Medical certificate attachment</div>';
    if (String(row[11] || '')) {
        html += '<div class="review-value"><a href="' + RTW.escapeHtml(row[11]) +
            '" target="_blank" rel="noopener">' + RTW.escapeHtml(row[12] || 'View attachment') + '</a></div>';
    } else {
        html += '<div class="review-value">None</div>';
    }
    var staffSignature = String(row[10] || '');
    html += '<div class="review-label">Staff signature</div>';
    html += staffSignature.indexOf('data:image') === 0
        ? '<img class="review-img" src="' + staffSignature + '" alt="Staff signature">'
        : '<div class="review-value">None</div>';
    byId('reviewInfo').innerHTML = html;

    byId('review-comments').value = row[13] || '';
    var saved = String(row[14] || '');
    if (saved.indexOf('data:image') === 0) {
        byId('existing-supervisor-image').src = saved;
        byId('existing-supervisor-wrap').classList.remove('hidden');
    } else {
        byId('existing-supervisor-image').removeAttribute('src');
        byId('existing-supervisor-wrap').classList.add('hidden');
    }
    if (supervisorPad) supervisorPad.clearPad();
    byId('editor').classList.remove('hidden');
    if (supervisorPad) supervisorPad.resizePad();
    autoGrowComments();
    byId('editor').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function autoGrowComments() {
    var field = byId('review-comments');
    field.style.height = 'auto';
    field.style.height = (field.scrollHeight + 2) + 'px';
}

function compactSignature(canvas) {
    var temp = document.createElement('canvas');
    var maxW = 1200;
    var maxH = 300;
    var ratio = Math.min(maxW / canvas.width, maxH / canvas.height, 1);
    temp.width = Math.max(1, Math.round(canvas.width * ratio));
    temp.height = Math.max(1, Math.round(canvas.height * ratio));
    var ctx = temp.getContext('2d');
    if ('imageSmoothingEnabled' in ctx) ctx.imageSmoothingEnabled = true;
    if ('imageSmoothingQuality' in ctx) ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, temp.width, temp.height);
    ctx.drawImage(canvas, 0, 0, temp.width, temp.height);
    return temp.toDataURL('image/png');
}

function currentReviewSignature() {
    if (supervisorPad && supervisorPad.hasInk()) {
        return compactSignature(byId('review-supervisor-signature'));
    }
    if (clearedSupervisor) return '';
    if (currentReviewIndex < 0) return '';
    return String(allRows[currentReviewIndex][14] || '');
}

function saveReview(afterSaved) {
    if (currentReviewIndex < 0) {
        setTableStatus('Select a submission first.');
        return;
    }
    var row = allRows[currentReviewIndex];
    if (!String(row[15] || '')) {
        setTableStatus('This submission has no ID. Reload the submissions and try again.');
        return;
    }
    var comments = byId('review-comments').value;
    var signature = supervisorPad && supervisorPad.hasInk() ? compactSignature(byId('review-supervisor-signature')) : '';
    var saveButton = byId('btn-save-review');
    var pdfButton = byId('btn-save-review-pdf');
    var payload = {
        action: 'update',
        id: row[15],
        comments: comments,
        supervisorSignature: signature,
        clearSupervisorSignature: clearedSupervisor
    };
    saveButton.disabled = true;
    pdfButton.disabled = true;
    setTableStatus('Saving review...');
    postPayload(payload, function (ok) {
        saveButton.disabled = false;
        pdfButton.disabled = false;
        setTableStatus(ok ? 'Review saved.' : 'Could not save the review.');
        if (!ok) return;
        row[13] = comments;
        if (signature) row[14] = signature;
        else if (clearedSupervisor) row[14] = '';
        row[16] = new Date().toISOString();
        if (supervisorPad) supervisorPad.clearPad();
        clearedSupervisor = false;
        if (String(row[14] || '').indexOf('data:image') === 0) {
            byId('existing-supervisor-image').src = row[14];
            byId('existing-supervisor-wrap').classList.remove('hidden');
        }
        byId('reviewSavedOverlay').classList.remove('hidden');
        if (afterSaved) afterSaved();
        else setTimeout(loadRows, 1200);
    });
}

function reviewFileBase(row) {
    return RTW.fileBase(row[1], row[2]);
}

function reviewData() {
    var row = allRows[currentReviewIndex];
    return {
        date: row[4],
        staffNo: row[2],
        name: row[1],
        shift: row[3],
        absenceDate: row[5],
        notified: row[6],
        medical: row[7],
        clinic: row[8],
        explanation: row[9],
        staffSignature: row[10],
        mcName: row[12],
        mcUrl: row[11],
        supervisorComments: byId('review-comments').value,
        supervisorSignature: currentReviewSignature()
    };
}

function populatePdfSheet() {
    if (currentReviewIndex < 0) return null;
    var data = reviewData();
    var sheet = byId('pdfSheet');
    sheet.innerHTML = RTW.buildStaticForm(data, true);
    RTW.fitStaticText(sheet);
    return data;
}

function saveReviewHtml() {
    if (currentReviewIndex < 0) {
        setTableStatus('Select a submission first.');
        return;
    }
    saveReview(function () {
        var data = populatePdfSheet();
        if (!data) return;
        RTW.ensureAssets(function () {
            RTW.saveHtml(reviewFileBase(allRows[currentReviewIndex]) + '.html', byId('pdfSheet').innerHTML,
                'Return to Work Form - ' + (data.name || data.staffNo || 'Staff'), function () {
                    setTableStatus('Filled form saved.');
                });
        });
    });
}

function saveReviewPdf() {
    if (currentReviewIndex < 0) {
        setTableStatus('Select a submission first.');
        return;
    }
    saveReview(function () {
        setTableStatus('Preparing PDF...');
        RTW.ensureAssets(function () {
            var data = populatePdfSheet();
            if (!data) return;
            RTW.savePdf(byId('pdfSheet'), reviewFileBase(allRows[currentReviewIndex]) + '.pdf', function (err) {
                if (err) {
                    setTableStatus('Could not create the PDF. Please use Print instead.');
                } else {
                    setTableStatus('PDF saved.');
                }
            });
        });
    });
}

function printReview() {
    if (currentReviewIndex < 0) {
        setTableStatus('Select a submission first.');
        return;
    }
    saveReview(function () {
        RTW.ensureAssets(function () {
            var data = populatePdfSheet();
            if (!data) return;
            RTW.printHtml(byId('pdfSheet').innerHTML, 'Return to Work Form - ' + (data.name || data.staffNo || 'Staff'));
        });
    });
}

function deleteSubmission(index, afterDeleted) {
    var row = allRows[index];
    if (!row || !String(row[15] || '')) return;
    postPayload({ action: 'delete', password: adminPassword, id: row[15] }, function (ok) {
        setTableStatus(ok ? 'Submission deleted.' : 'Could not delete the submission.');
        if (afterDeleted) afterDeleted(ok);
        else if (ok) setTimeout(loadRows, 1200);
    });
}

function rowTimestamp(row) {
    var value = row[0];
    if (!value) return 0;
    var time = new Date(value).getTime();
    return isNaN(time) ? 0 : time;
}

function deleteDuplicates() {
    if (allRows.length < 2) {
        setTableStatus('There are not enough submissions to check for duplicates.');
        return;
    }
    var groups = {};
    allRows.forEach(function (row, index) {
        var key = [row[2], row[4], row[5]].join('|');
        if (!groups[key]) groups[key] = [];
        groups[key].push({ index: index, time: rowTimestamp(row) });
    });
    var remove = [];
    for (var key in groups) {
        if (!Object.prototype.hasOwnProperty.call(groups, key)) continue;
        var group = groups[key];
        if (group.length < 2) continue;
        group.sort(function (a, b) { return b.time - a.time; });
        for (var i = 1; i < group.length; i++) remove.push(group[i].index);
    }
    if (remove.length === 0) {
        setTableStatus('No duplicates found.');
        return;
    }
    if (!window.confirm('Delete ' + remove.length + ' duplicate submission(s)? This cannot be undone.')) {
        return;
    }
    setTableStatus('Deleting ' + remove.length + ' duplicate(s)...');
    var remaining = remove.length;
    var failed = 0;
    function next() {
        if (remaining === 0) {
            setTableStatus(failed === 0 ? 'Duplicates deleted.' : failed + ' duplicate(s) could not be deleted.');
            setTimeout(loadRows, 1200);
            return;
        }
        remaining--;
        deleteSubmission(remove[remaining], function (ok) {
            if (!ok) failed++;
            next();
        });
    }
    next();
}

function csvCell(value) {
    var text = String(value == null ? '' : value).replace(/\r?\n/g, ' ');
    return '"' + text.replace(/"/g, '""') + '"';
}

function exportCsv() {
    if (allRows.length === 0) {
        setTableStatus('No submissions to export.');
        return;
    }
    var headers = ['Timestamp', 'Name', 'Staff No.', 'Shift', 'Date', 'Date of Absence',
        'Staff Notified', 'Medical Certificate', 'Clinic/Hospital', 'Explanation',
        'Staff Signature', 'MC File URL', 'MC File Name', 'Supervisor Comments',
        'Supervisor Signature', 'ID', 'Reviewed At', 'Link ID'];
    var lines = [headers.map(csvCell).join(',')];
    allRows.forEach(function (row) {
        lines.push(row.map(csvCell).join(','));
    });
    var blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.download = 'return_to_work_forms.csv';
    link.href = url;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTableStatus('CSV exported.');
}

byId('btn-load').addEventListener('click', loadRows);
byId('password').addEventListener('keydown', function (event) {
    if (event.key === 'Enter') loadRows();
});
byId('rosterFile').addEventListener('change', handleRosterFile);
byId('btn-upload-roster').addEventListener('click', uploadRoster);
byId('btn-reload-roster').addEventListener('click', loadRoster);
byId('btn-refresh-roster').addEventListener('click', loadRoster);
byId('btn-create-links').addEventListener('click', createLinks);
byId('btn-refresh-all').addEventListener('click', refreshAll);
byId('btn-load-rows').addEventListener('click', loadRows);
byId('btn-export-csv').addEventListener('click', exportCsv);
byId('btn-delete-duplicates').addEventListener('click', deleteDuplicates);
byId('btn-save-review').addEventListener('click', function () { saveReview(); });
byId('btn-save-review-html').addEventListener('click', saveReviewHtml);
byId('btn-save-review-pdf').addEventListener('click', saveReviewPdf);
byId('btn-print-review').addEventListener('click', printReview);
byId('btn-close-review').addEventListener('click', function () {
    byId('editor').classList.add('hidden');
    currentReviewIndex = -1;
});
byId('btn-clear-supervisor-signature').addEventListener('click', function () {
    if (supervisorPad) supervisorPad.clearPad();
});
byId('btn-remove-saved-signature').addEventListener('click', function () {
    clearedSupervisor = true;
    byId('existing-supervisor-image').removeAttribute('src');
    byId('existing-supervisor-wrap').classList.add('hidden');
    setTableStatus('Saved supervisor signature will be removed when you save.');
});
byId('review-comments').addEventListener('input', autoGrowComments);
byId('btn-review-saved-ok').addEventListener('click', function () {
    byId('reviewSavedOverlay').classList.add('hidden');
});

byId('rows').addEventListener('click', function (event) {
    var reviewButton = findButton(event.target, 'btn-review', this);
    if (reviewButton) {
        openReview(parseInt(reviewButton.getAttribute('data-index'), 10));
        return;
    }
    var deleteButton = findButton(event.target, 'btn-delete', this);
    if (deleteButton) {
        var index = parseInt(deleteButton.getAttribute('data-index'), 10);
        if (window.confirm('Delete this submission? This cannot be undone.')) {
            deleteSubmission(index);
        }
    }
});

byId('rosterRows').addEventListener('click', function (event) {
    var copyButton = findButton(event.target, 'btn-copy', this);
    if (copyButton) {
        copyText(personalLink(allRoster[parseInt(copyButton.getAttribute('data-index'), 10)]));
        return;
    }
    var waButton = findButton(event.target, 'btn-wa', this);
    if (waButton) {
        window.open(whatsappLink(allRoster[parseInt(waButton.getAttribute('data-index'), 10)]), '_blank');
        return;
    }
    var openButton = findButton(event.target, 'btn-open', this);
    if (openButton) {
        window.open(personalLink(allRoster[parseInt(openButton.getAttribute('data-index'), 10)]), '_blank');
    }
});

supervisorPad = RTW.setupSignaturePad('review-supervisor-signature');

var SHARED_ADMIN_KEY = 'staffFormsAdminPassword';

function readSharedPassword() {
    try {
        return sessionStorage.getItem(SHARED_ADMIN_KEY) || '';
    } catch (err) {
        return '';
    }
}

function storeSharedPassword(value) {
    try {
        if (value) sessionStorage.setItem(SHARED_ADMIN_KEY, value);
        else sessionStorage.removeItem(SHARED_ADMIN_KEY);
    } catch (err) {}
}

byId('btn-logout').addEventListener('click', function () {
    storeSharedPassword('');
    window.location.href = 'https://jpt028.github.io/';
});

(function initSharedLogin() {
    var shared = readSharedPassword();
    if (!shared) return;
    byId('password').value = shared;
    loadRows();
})();
