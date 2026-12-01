
var staffLinkId = getQueryParam('sid');
var staffLinkValid = !staffLinkId;
var staffSignaturePad = null;
var mcFileData = '';
var mcFileDataUrl = '';
var mcFileName = '';
var mcFileType = '';
var submitting = false;

function getQueryParam(name) {
    var match = new RegExp('[?&]' + name + '=([^&]*)').exec(window.location.search || '');
    return match ? decodeURIComponent(match[1].replace(/\+/g, ' ')) : '';
}

function byId(id) {
    return document.getElementById(id);
}

function valueOf(id) {
    var field = byId(id);
    return field ? String(field.value || '').trim() : '';
}

function selectedRadio(name) {
    var fields = document.getElementsByName(name);
    for (var i = 0; i < fields.length; i++) {
        if (fields[i].checked) return fields[i].value;
    }
    return '';
}

function setMessage(text) {
    byId('message').textContent = text || '';
}

function setMessageWithLink(text, url, label) {
    var box = byId('message');
    box.textContent = text || '';
    var link = document.createElement('a');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener';
    link.textContent = label || 'Open saved form';
    link.style.marginLeft = '8px';
    box.appendChild(link);
}

function autoGrow(field) {
    field.style.height = 'auto';
    field.style.height = (field.scrollHeight + 2) + 'px';
}

function jsonpGet(params, onSuccess, onError) {
    if (!window.RTW_CONFIG || !RTW_CONFIG.appsScriptUrl || RTW_CONFIG.appsScriptUrl.indexOf('PASTE_') === 0) {
        onError();
        return;
    }
    var query = [];
    for (var key in params) {
        if (Object.prototype.hasOwnProperty.call(params, key)) {
            query.push(encodeURIComponent(key) + '=' + encodeURIComponent(params[key]));
        }
    }
    var callback = 'rtwLookup_' + new Date().getTime() + '_' + Math.floor(Math.random() * 100000);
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
    script.src = RTW_CONFIG.appsScriptUrl + '?' + query.join('&');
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
    }, 15000);
    document.body.appendChild(script);
}

function postPayload(payload, done) {
    if (!window.RTW_CONFIG || !RTW_CONFIG.appsScriptUrl || RTW_CONFIG.appsScriptUrl.indexOf('PASTE_') === 0) {
        done(false);
        return;
    }
    fetch(RTW_CONFIG.appsScriptUrl, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload)
    }).then(function () {
        done(true);
    }).catch(function () {
        done(false);
    });
}

function lookupStaff() {
    if (!staffLinkId) return;
    jsonpGet({ action: 'lookup', id: staffLinkId }, function (data) {
        if (!data.ok) {
            staffLinkValid = false;
            byId('btn-submit').disabled = true;
            setMessage(data.error || 'This personal link is not valid. Please contact your supervisor.');
            return;
        }
        staffLinkValid = true;
        byId('f-staff-no').value = data.staffNo || '';
        byId('f-name').value = data.name || '';
        byId('f-shift').value = data.shift || '';
        byId('f-staff-no').readOnly = !!data.staffNo;
        byId('f-name').readOnly = !!data.name;
        byId('f-shift').readOnly = !!data.shift;
        setMessage(data.name && data.shift ? '' : 'Please complete any missing name or shift details.');
    }, function () {
        staffLinkValid = false;
        byId('btn-submit').disabled = true;
        setMessage('Could not load your staff details. Please check your internet connection or contact your supervisor.');
    });
}

function updateMcVisibility() {
    var medical = selectedRadio('medical');
    var wrap = byId('mc-upload-wrap');
    if (medical === 'No' || !medical) {
        wrap.classList.add('hidden');
        resetMcFile();
        byId('mc-file').value = '';
    } else {
        wrap.classList.remove('hidden');
    }
}

function resetMcFile() {
    mcFileData = '';
    mcFileDataUrl = '';
    mcFileName = '';
    mcFileType = '';
    byId('mc-status').textContent = '';
    byId('mc-preview').innerHTML = '';
}

function handleMcFileChange() {
    var input = byId('mc-file');
    var file = input.files && input.files[0];
    resetMcFile();
    if (!file) return;
    var name = String(file.name || '');
    var ext = name.toLowerCase().split('.').pop();
    var allowed = ext === 'jpg' || ext === 'jpeg' || ext === 'png' || ext === 'pdf';
    if (!allowed) {
        input.value = '';
        byId('mc-status').textContent = 'Please choose a JPEG, PNG, or PDF file.';
        return;
    }
    if (file.size > 7 * 1024 * 1024) {
        input.value = '';
        byId('mc-status').textContent = 'The file is too large. Please choose a file smaller than 7 MB.';
        return;
    }
    var reader = new FileReader();
    reader.onload = function () {
        var result = String(reader.result || '');
        var comma = result.indexOf(',');
        if (comma === -1) {
            byId('mc-status').textContent = 'Could not read the selected file.';
            return;
        }
        mcFileData = result.slice(comma + 1);
        mcFileDataUrl = result;
        mcFileName = name;
        mcFileType = file.type || (ext === 'pdf' ? 'application/pdf' : 'image/' + ext);
        byId('mc-status').textContent = 'Selected: ' + name;
        var preview = byId('mc-preview');
        preview.innerHTML = '';
        if (ext === 'pdf') {
            var link = document.createElement('a');
            link.href = result;
            link.target = '_blank';
            link.rel = 'noopener';
            link.textContent = 'Open selected PDF';
            preview.appendChild(link);
        } else {
            var image = document.createElement('img');
            image.src = result;
            image.alt = 'Medical certificate preview';
            preview.appendChild(image);
        }
    };
    reader.onerror = function () {
        byId('mc-status').textContent = 'Could not read the selected file.';
    };
    reader.readAsDataURL(file);
}

function currentData() {
    return {
        date: valueOf('f-date'),
        staffNo: valueOf('f-staff-no'),
        name: valueOf('f-name'),
        shift: valueOf('f-shift'),
        absenceDate: valueOf('f-absence-date'),
        notified: selectedRadio('notified'),
        medical: selectedRadio('medical'),
        clinic: valueOf('f-clinic'),
        explanation: valueOf('f-explanation'),
        staffSignature: staffSignaturePad && staffSignaturePad.hasInk() ? staffSignaturePad.toDataURL('image/png') : '',
        mcName: mcFileName,
        mcUrl: ''
    };
}

function populatePdfSheet() {
    var data = currentData();
    var sheet = byId('pdfSheet');
    sheet.innerHTML = RTW.buildStaticForm(data, false);
    RTW.fitStaticText(sheet);
    return data;
}

function saveFilledForm() {
    RTW.ensureAssets(function () {
        var data = populatePdfSheet();
        var title = 'Return to Work Form - ' + (data.name || data.staffNo || 'Staff');
        RTW.saveHtml(RTW.fileBase(data.name, data.staffNo) + '.html', byId('pdfSheet').innerHTML, title, function (url) {
            setMessageWithLink('Filled form saved.', url, 'Open saved form');
        });
    });
}

function saveAsPdf() {
    setMessage('Preparing PDF...');
    RTW.ensureAssets(function () {
        var data = populatePdfSheet();
        RTW.savePdf(byId('pdfSheet'), RTW.fileBase(data.name, data.staffNo) + '.pdf', function (err) {
            if (err) {
                console.error(err);
                setMessage('Could not create the PDF. Please use Print instead.');
            } else {
                setMessage('PDF saved.');
            }
        });
    });
}

function printForm() {
    RTW.ensureAssets(function () {
        var data = populatePdfSheet();
        RTW.printHtml(byId('pdfSheet').innerHTML, 'Return to Work Form - ' + (data.name || data.staffNo || 'Staff'));
    });
}

function validateForm() {
    if (!staffLinkId) return 'Please open the personal link sent by your supervisor.';
    if (!staffLinkValid) return 'Please use the personal link sent by your supervisor.';
    if (!valueOf('f-date')) return 'Please select the date.';
    if (!valueOf('f-staff-no')) return 'Please enter your staff number.';
    if (!valueOf('f-name')) return 'Please enter your name.';
    if (!valueOf('f-shift')) return 'Please enter your shift.';
    if (!valueOf('f-absence-date')) return 'Please select the date of absence.';
    if (!selectedRadio('notified')) return 'Please select whether you notified your supervisor before the start of your shift.';
    if (!selectedRadio('medical')) return 'Please select whether a medical certificate was provided.';
    var medical = selectedRadio('medical');
    if (medical === 'MC Attached' && !mcFileData) {
        return 'Please upload your medical certificate, or choose another option.';
    }
    if ((medical === 'Yes' || medical === 'MC Attached') && !valueOf('f-clinic')) {
        return 'Please enter the name of the clinic or hospital.';
    }
    if (!staffSignaturePad || !staffSignaturePad.hasInk()) return 'Please sign in the Staff Signature box.';
    return '';
}

function submitForm() {
    if (submitting) return;
    var error = validateForm();
    if (error) {
        setMessage(error);
        return;
    }
    submitting = true;
    var button = byId('btn-submit');
    button.disabled = true;
    button.textContent = 'Submitting...';
    setMessage('Submitting your form...');
    var data = currentData();
    postPayload({
        action: 'submit',
        linkId: staffLinkId,
        name: data.name,
        staffNo: data.staffNo,
        shift: data.shift,
        date: data.date,
        absenceDate: data.absenceDate,
        notified: data.notified,
        medical: data.medical,
        clinic: data.clinic,
        explanation: data.explanation,
        staffSignature: data.staffSignature,
        medicalCertificateData: mcFileData,
        medicalCertificateName: mcFileName,
        medicalCertificateType: mcFileType
    }, function (ok) {
        if (!ok) {
            submitting = false;
            button.disabled = false;
            button.textContent = 'Submit to Supervisor';
            setMessage('Could not submit. Please check your internet connection and try again.');
            return;
        }
        button.textContent = 'Submitted';
        setMessage('');
        byId('submitOverlay').classList.remove('hidden');
    });
}

byId('f-date').value = RTW.todayValue();
staffSignaturePad = RTW.setupSignaturePad('staff-signature');

Array.prototype.forEach.call(document.querySelectorAll('textarea.field'), function (field) {
    field.addEventListener('input', function () {
        autoGrow(field);
    });
    autoGrow(field);
});

Array.prototype.forEach.call(document.getElementsByName('medical'), function (field) {
    field.addEventListener('change', updateMcVisibility);
});
Array.prototype.forEach.call(document.getElementsByName('notified'), function (field) {
    field.addEventListener('change', function () { setMessage(''); });
});

byId('mc-file').addEventListener('change', handleMcFileChange);
byId('btn-clear-staff-signature').addEventListener('click', function () {
    staffSignaturePad.clearPad();
});
byId('btn-save-html').addEventListener('click', saveFilledForm);
byId('btn-save-pdf').addEventListener('click', saveAsPdf);
byId('btn-print').addEventListener('click', printForm);
byId('btn-submit').addEventListener('click', submitForm);
byId('btn-submit-ok').addEventListener('click', function () {
    byId('submitOverlay').classList.add('hidden');
});

if (staffLinkId) {
    lookupStaff();
}
