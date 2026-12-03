(function () {
    var RTW = window.RTW = window.RTW || {};
    RTW.cssText = RTW.cssText || '';
    RTW.logoDataUrl = RTW.logoDataUrl || '';

    RTW.escapeHtml = function (value) {
        return String(value == null ? '' : value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    };

    RTW.normalizeDate = function (value) {
        var text = String(value || '').trim();
        if (!text) return '';
        if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
        if (/^\d{4}-\d{2}-\d{2}T/.test(text)) {
            var date = new Date(text);
            if (!isNaN(date.getTime())) {
                var month = String(date.getMonth() + 1);
                var day = String(date.getDate());
                if (month.length < 2) month = '0' + month;
                if (day.length < 2) day = '0' + day;
                return date.getFullYear() + '-' + month + '-' + day;
            }
        }
        return text;
    };

    RTW.dateOnly = function (value) {
        var match = /^(\d{4})-(\d{2})-(\d{2})/.exec(RTW.normalizeDate(value));
        return match ? match[1] + '-' + match[2] + '-' + match[3] : '';
    };

    RTW.formatDate = function (value) {
        var text = String(value || '').trim();
        if (!text) return '';
        var match = /^(\d{4})-(\d{2})-(\d{2})/.exec(RTW.normalizeDate(text));
        if (!match) return text;
        var months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        var month = months[parseInt(match[2], 10) - 1] || match[2];
        return match[3] + ' ' + month + ' ' + match[1].slice(-2);
    };

    RTW.todayValue = function () {
        var now = new Date();
        var month = String(now.getMonth() + 1);
        var day = String(now.getDate());
        if (month.length < 2) month = '0' + month;
        if (day.length < 2) day = '0' + day;
        return now.getFullYear() + '-' + month + '-' + day;
    };

    RTW.dateRangeDays = function (start, end) {
        var startMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(RTW.normalizeDate(start));
        var endMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(RTW.normalizeDate(end));
        if (!startMatch || !endMatch) return 0;
        var startTime = Date.UTC(
            parseInt(startMatch[1], 10),
            parseInt(startMatch[2], 10) - 1,
            parseInt(startMatch[3], 10)
        );
        var endTime = Date.UTC(
            parseInt(endMatch[1], 10),
            parseInt(endMatch[2], 10) - 1,
            parseInt(endMatch[3], 10)
        );
        if (endTime < startTime) return 0;
        return Math.round((endTime - startTime) / 86400000) + 1;
    };

    RTW.absenceParts = function (data) {
        data = data || {};
        var start = String(data.absenceDate || '').trim();
        var end = String(data.absenceEnd || '').trim();
        var days = parseInt(data.absenceDays, 10);
        var packed = /^(\d{4}-\d{2}-\d{2})\|(\d{4}-\d{2}-\d{2})\|(\d+)$/.exec(start);
        if (packed) {
            start = packed[1];
            if (!end) end = packed[2];
            if (!(days > 0)) days = parseInt(packed[3], 10);
        } else {
            start = RTW.normalizeDate(start);
        }
        end = RTW.normalizeDate(end);
        if (!end) end = start;
        if (!(days > 0)) days = RTW.dateRangeDays(start, end);
        return { start: start, end: end, days: days };
    };

    RTW.absenceDays = function (data) {
        return RTW.absenceParts(data).days;
    };

    RTW.fileBase = function (name, staffNo) {
        function clean(value) {
            return String(value || '')
                .replace(/[\\/:*?"<>|]/g, '')
                .replace(/\s+/g, ' ')
                .trim()
                .replace(/\s/g, '_');
        }
        var parts = [];
        if (clean(name)) parts.push(clean(name));
        if (clean(staffNo)) parts.push(clean(staffNo));
        parts.push('return_to_work_form');
        return parts.join('_');
    };

    RTW.signatureMarkup = function (source, alt) {
        var src = String(source || '');
        if (src.indexOf('data:image') !== 0) {
            return '<div class="static-signature empty"></div>';
        }
        return '<img class="static-signature" src="' + RTW.escapeHtml(src) + '" alt="' + RTW.escapeHtml(alt || 'Signature') + '">';
    };

    RTW.staticOption = function (label, selected) {
        return '<span class="static-option"><span class="static-check">' +
            (selected ? '&#10003;' : '') +
            '</span>' + RTW.escapeHtml(label) + '</span>';
    };

    RTW.buildStaticForm = function (data, includeSupervisor) {
        data = data || {};
        var notified = String(data.notified || '').toLowerCase();
        var medical = String(data.medical || '').toLowerCase();
        var logoSrc = RTW.logoDataUrl || 'assets/logo.png';
        var html = [];

        html.push('<img class="logo" src="' + RTW.escapeHtml(logoSrc) + '" alt="Company logo">');
        html.push('<h1>RETURN TO WORK FORM</h1>');
        html.push('<div class="subtitle">(MUST BE FILLED OUT &amp; SUBMITTED ON THE DAY OF RETURN TO DUTY)</div>');

        html.push('<div class="form-row"><span class="field-label">DATE:</span><span class="static-value">' + RTW.escapeHtml(RTW.formatDate(data.date)) + '</span></div>');
        html.push('<div class="form-row"><span class="field-label">STAFF NO:</span><span class="static-value">' + RTW.escapeHtml(data.staffNo) + '</span></div>');
        html.push('<div class="form-row"><span class="field-label">NAME:</span><span class="static-value">' + RTW.escapeHtml(data.name) + '</span></div>');
        html.push('<div class="form-row"><span class="field-label">SHIFT:</span><span class="static-value">' + RTW.escapeHtml(data.shift) + '</span></div>');
        var absence = RTW.absenceParts(data);
        html.push('<div class="form-row"><span class="field-label">DATE OF ABSENCE - DATE 1 (START):</span><span class="static-value">' + RTW.escapeHtml(RTW.formatDate(absence.start)) + '</span></div>');
        html.push('<div class="form-row"><span class="field-label">DATE OF ABSENCE - DATE 2 (END):</span><span class="static-value">' + RTW.escapeHtml(RTW.formatDate(absence.end)) + '</span></div>');
        html.push('<div class="form-row"><span class="field-label">EQUIVALENT NUMBER OF DAYS:</span><span class="static-value">' + RTW.escapeHtml(absence.days || '') + '</span></div>');

        if (includeSupervisor) {
            html.push('<div class="choice-block"><div class="choice-title">STAFF NOTIFIED OF HIS/HER ABSENCE BEFORE THE START OF SHIFT</div><div class="static-options">' +
                RTW.staticOption('YES', notified === 'yes') +
                RTW.staticOption('NO', notified === 'no') +
                '</div></div>');
        }

        html.push('<div class="choice-block"><div class="choice-title">MEDICAL CERTIFICATE PROVIDED</div><div class="static-options">' +
            RTW.staticOption('YES', medical === 'yes') +
            RTW.staticOption('MC ATTACHED', medical === 'mc attached' || medical === 'mc_attached') +
            RTW.staticOption('NO', medical === 'no') +
            '</div></div>');

        if (data.mcName || data.mcUrl) {
            var mcText = data.mcName ? ('Medical certificate attached: ' + data.mcName) : 'Medical certificate attached.';
            html.push('<div class="static-mc">' + RTW.escapeHtml(mcText));
            if (data.mcUrl) {
                html.push(' <a href="' + RTW.escapeHtml(data.mcUrl) + '">View attachment</a>');
            }
            html.push('</div>');
        }

        html.push('<div class="form-row"><span class="field-label">NAME OF CLINIC/HOSPITAL</span><span class="static-value">' + RTW.escapeHtml(data.clinic) + '</span></div>');
        html.push('<div class="section-label">STAFF EXPLANATION (IF UNAUTHORIZED ABSENCE/NO MC PROVIDED)</div>');
        html.push('<div class="static-text explanation">' + RTW.escapeHtml(data.explanation) + '</div>');
        html.push('<div class="sig-block">' + RTW.signatureMarkup(data.staffSignature, 'Staff signature') + '<div class="sig-caption">SIGNATURE (STAFF):</div></div>');

        if (includeSupervisor) {
            html.push('<div class="section-label">COMMENTS (SUPERVISOR):</div>');
            html.push('<div class="static-text comments">' + RTW.escapeHtml(data.supervisorComments) + '</div>');
            html.push('<div class="sig-block">' + RTW.signatureMarkup(data.supervisorSignature, 'Supervisor signature') + '<div class="sig-caption">SIGNATURE (SUPERVISOR):</div></div>');
        }

        return html.join('');
    };

    RTW.ensureAssets = function (callback) {
        var pending = 2;
        var finished = false;
        function done() {
            pending--;
            if (pending <= 0 && !finished) {
                finished = true;
                callback();
            }
        }
        if (RTW.cssText) {
            done();
        } else {
            fetch('styles.css').then(function (response) {
                return response.text();
            }).then(function (text) {
                RTW.cssText = text || '';
                done();
            }).catch(function () {
                done();
            });
        }
        if (RTW.logoDataUrl) {
            done();
        } else {
            var image = new Image();
            image.onload = function () {
                try {
                    var canvas = document.createElement('canvas');
                    canvas.width = image.naturalWidth || image.width;
                    canvas.height = image.naturalHeight || image.height;
                    canvas.getContext('2d').drawImage(image, 0, 0);
                    RTW.logoDataUrl = canvas.toDataURL('image/png');
                } catch (err) {
                    RTW.logoDataUrl = '';
                }
                done();
            };
            image.onerror = done;
            image.src = 'assets/logo.png';
        }
    };

    RTW.staticDocument = function (bodyHtml, title) {
        return '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">' +
            '<meta name="viewport" content="width=device-width, initial-scale=1">' +
            '<title>' + RTW.escapeHtml(title) + '</title><style>' + RTW.cssText +
            '\n@page { size: A4 portrait; margin: 10mm 12mm; }\nhtml, body { margin: 0; padding: 0; background: #fff; }\n.paper { margin: 0 auto; box-shadow: none; }\n' +
            '</style></head><body><div class="paper output-mode">' + bodyHtml + '</div></body></html>';
    };

    RTW.saveHtml = function (fileName, bodyHtml, title, callback) {
        RTW.ensureAssets(function () {
            var html = RTW.staticDocument(bodyHtml, title);
            var blob = new Blob([html], { type: 'text/html;charset=utf-8' });
            var url = URL.createObjectURL(blob);
            var link = document.createElement('a');
            link.download = fileName;
            link.href = url;
            document.body.appendChild(link);
            link.click();
            link.remove();
            callback(url);
        });
    };

    RTW.fitPrintDocument = function (doc) {
        try {
            var paper = doc.querySelector('.paper');
            if (!paper) return;
            paper.style.zoom = '';
            var pxPerMm = 96 / 25.4;
            var contentMm = (paper.scrollHeight / pxPerMm) - 20;
            var availableMm = 297 - 22;
            if (contentMm > availableMm) {
                paper.style.zoom = String(Math.max(0.5, availableMm / contentMm));
            }
        } catch (err) {}
    };

    RTW.printHtml = function (bodyHtml, title) {
        RTW.ensureAssets(function () {
            var html = RTW.staticDocument(bodyHtml, title);
            var frame = document.createElement('iframe');
            frame.setAttribute('title', title || 'Print form');
            frame.style.position = 'fixed';
            frame.style.left = '-10000px';
            frame.style.top = '0';
            frame.style.width = '210mm';
            frame.style.height = '297mm';
            frame.style.border = '0';
            document.body.appendChild(frame);
            var doc = frame.contentWindow.document;
            doc.open();
            doc.write(html);
            doc.close();
            RTW.fitPrintDocument(doc);
            setTimeout(function () {
                try {
                    frame.contentWindow.focus();
                    frame.contentWindow.print();
                } catch (err) {}
                setTimeout(function () {
                    if (frame.parentNode) frame.parentNode.removeChild(frame);
                }, 60000);
            }, 600);
        });
    };

    RTW.fitStaticText = function (container) {
        Array.prototype.forEach.call(container.querySelectorAll('.static-text'), function (field) {
            field.style.fontSize = '';
            var size = parseFloat(window.getComputedStyle(field).fontSize) || 10.5;
            var minSize = 6;
            var guard = 0;
            while (field.scrollHeight > field.clientHeight + 1 && size > minSize && guard < 40) {
                size -= 0.5;
                field.style.fontSize = size + 'px';
                guard++;
            }
        });
    };

    RTW.savePdf = function (element, fileName, callback) {
        if (typeof html2canvas !== 'function' || !window.jspdf || !window.jspdf.jsPDF) {
            callback(new Error('PDF export is unavailable.'));
            return;
        }
        var originalStyle = element.getAttribute('style') || '';
        element.style.left = '0';
        element.style.top = '0';
        element.style.zIndex = '9999';
        function restore() {
            element.setAttribute('style', originalStyle);
        }
        html2canvas(element, {
            scale: 1.5,
            backgroundColor: '#ffffff',
            useCORS: true
        }).then(function (canvas) {
            try {
                var image = canvas.toDataURL('image/jpeg', 0.95);
                var pdf = new window.jspdf.jsPDF('p', 'mm', 'a4');
                pdf.addImage(image, 'JPEG', 0, 0, 210, 297);
                var link = document.createElement('a');
                link.download = fileName;
                link.href = pdf.output('datauristring');
                document.body.appendChild(link);
                link.click();
                link.remove();
                restore();
                callback(null);
            } catch (err) {
                restore();
                callback(err);
            }
        }).catch(function (err) {
            restore();
            callback(err);
        });
    };

    RTW.setupSignaturePad = function (canvasId) {
        var canvas = document.getElementById(canvasId);
        if (!canvas) return null;
        var ctx = canvas.getContext('2d');
        var strokes = [];
        var current = null;
        var drawing = false;

        function applyStyle() {
            ctx.lineWidth = 2.4;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            ctx.strokeStyle = '#000';
        }

        function redraw() {
            var ratio = Math.max(window.devicePixelRatio || 1, 1);
            ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
            ctx.clearRect(0, 0, canvas.width / ratio, canvas.height / ratio);
            applyStyle();
            strokes.forEach(function (stroke) {
                if (!stroke.length) return;
                ctx.beginPath();
                ctx.moveTo(stroke[0].x, stroke[0].y);
                if (stroke.length === 1) {
                    ctx.lineTo(stroke[0].x + 0.1, stroke[0].y + 0.1);
                } else {
                    for (var i = 1; i < stroke.length; i++) {
                        ctx.lineTo(stroke[i].x, stroke[i].y);
                    }
                }
                ctx.stroke();
            });
        }

        function resize() {
            var ratio = Math.max(window.devicePixelRatio || 1, 1);
            var rect = canvas.getBoundingClientRect();
            var width = Math.max(1, Math.round(rect.width * ratio));
            var height = Math.max(1, Math.round(rect.height * ratio));
            if (canvas.width !== width || canvas.height !== height) {
                canvas.width = width;
                canvas.height = height;
            }
            redraw();
        }

        function localPoint(clientX, clientY) {
            var rect = canvas.getBoundingClientRect();
            return { x: clientX - rect.left, y: clientY - rect.top };
        }

        function start(clientX, clientY) {
            drawing = true;
            var p = localPoint(clientX, clientY);
            current = [p];
            strokes.push(current);
            redraw();
        }

        function move(clientX, clientY) {
            if (!drawing || !current) return;
            var p = localPoint(clientX, clientY);
            current.push(p);
            redraw();
        }

        function stop() {
            drawing = false;
            current = null;
        }

        if (window.PointerEvent) {
            canvas.addEventListener('pointerdown', function (event) {
                if (event.pointerType === 'mouse' && event.button !== 0) return;
                event.preventDefault();
                try { canvas.setPointerCapture(event.pointerId); } catch (err) {}
                start(event.clientX, event.clientY);
            }, { passive: false });
            canvas.addEventListener('pointermove', function (event) {
                if (!drawing) return;
                event.preventDefault();
                move(event.clientX, event.clientY);
            }, { passive: false });
            ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (type) {
                canvas.addEventListener(type, function (event) {
                    if (!drawing) return;
                    event.preventDefault();
                    stop();
                }, { passive: false });
            });
        } else {
            canvas.addEventListener('touchstart', function (event) {
                event.preventDefault();
                var touch = event.changedTouches[0];
                start(touch.clientX, touch.clientY);
            }, { passive: false });
            canvas.addEventListener('touchmove', function (event) {
                if (!drawing) return;
                event.preventDefault();
                var touch = event.changedTouches[0];
                move(touch.clientX, touch.clientY);
            }, { passive: false });
            ['touchend', 'touchcancel'].forEach(function (type) {
                canvas.addEventListener(type, function (event) {
                    if (!drawing) return;
                    event.preventDefault();
                    stop();
                }, { passive: false });
            });
            canvas.addEventListener('mousedown', function (event) {
                if (event.button !== 0) return;
                event.preventDefault();
                start(event.clientX, event.clientY);
            });
            window.addEventListener('mousemove', function (event) {
                if (!drawing) return;
                move(event.clientX, event.clientY);
            });
            window.addEventListener('mouseup', stop);
        }

        canvas.clearPad = function () {
            strokes.length = 0;
            current = null;
            drawing = false;
            redraw();
        };
        canvas.hasInk = function () {
            return strokes.length > 0;
        };
        canvas.resizePad = resize;

        resize();
        window.addEventListener('resize', resize);
        window.addEventListener('orientationchange', resize);
        window.addEventListener('load', resize);
        return canvas;
    };
})();
