(function () {
	'use strict';
	var D = window.PAUTIO_I18N || {};
	function t(s) { var r = D[s] || s; for (var i = 1; i < arguments.length; i++) r = r.replace(/%[sd]/, arguments[i]); return r; }
	document.documentElement.classList.add('pau-js');

	/* Copiar al portapapeles */
	document.addEventListener('click', function (e) {
		var btn = e.target.closest('[data-pau-copy]');
		if (!btn) return;
		var src = document.querySelector(btn.getAttribute('data-pau-copy'));
		if (!src) return;
		var text = src.textContent;
		var done = function () {
			var old = btn.textContent;
			btn.textContent = t('Copied');
			setTimeout(function () { btn.textContent = old; }, 1500);
		};
		if (navigator.clipboard && window.isSecureContext) {
			navigator.clipboard.writeText(text).then(done);
		} else {
			var r = document.createRange();
			r.selectNodeContents(src);
			var s = window.getSelection();
			s.removeAllRanges();
			s.addRange(r);
			try { document.execCommand('copy'); done(); } catch (x) {}
		}
	});

	/* Prioridad, categoría y responsable: se guardan al cambiar, en segundo plano. */
	document.addEventListener('change', function (e) {
		var sel = e.target.closest('[data-pau-autosave]');
		if (!sel || !sel.form) return;
		var label = sel.closest('label') || sel.parentNode;
		var note = label.querySelector('.pau-saved');
		if (!note) {
			note = document.createElement('span');
			note.className = 'pau-saved';
			note.setAttribute('role', 'status');
			(label.querySelector('.pau-label') || label).appendChild(note);
		}
		note.textContent = t('Saving…');
		note.classList.remove('is-error');
		var data = new FormData(sel.form);
		data.set('ajax', '1');
		fetch(sel.form.action, { method: 'POST', body: data, credentials: 'same-origin' })
			.then(function (r) { return r.json(); })
			.then(function (j) {
				if (!j || !j.success) throw new Error(j && j.data && j.data.message ? j.data.message : t('Could not save'));
				note.textContent = t('✓ Saved');
				clearTimeout(note._t);
				note._t = setTimeout(function () { note.textContent = ''; }, 1800);
			})
			.catch(function (err) {
				note.textContent = err.message || t('Could not save');
				note.classList.add('is-error');
			});
	});

	/* Evita doble envío y da respuesta inmediata al pulsar. */
	document.addEventListener('submit', function (e) {
		var f = e.target;
		if (!f.closest || !f.closest('.pau-app')) return;
		if (f.dataset.pauSent) { e.preventDefault(); return; }
		f.dataset.pauSent = '1';
		var b = e.submitter;
		if (b && b.tagName === 'BUTTON') {
			// El valor del botón pulsado debe viajar aunque lo deshabilitemos.
			if (b.name) {
				var h = document.createElement('input');
				h.type = 'hidden'; h.name = b.name; h.value = b.value;
				f.appendChild(h);
			}
			setTimeout(function () { b.disabled = true; b.classList.add('is-busy'); }, 0);
		}
	});

	/* ------------------------------------------------------------------
	 * Vista previa en vivo: la página real (mismo origen) a escala, desplazada
	 * hasta el elemento comentado y con el punto dibujado encima.
	 * ------------------------------------------------------------------ */
	function norm(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }
	function elText(n) {
		if (n.tagName === 'IMG') return 'img:' + (n.getAttribute('alt') || (n.currentSrc || n.src || '').split('/').pop().split('?')[0]);
		return norm(n.innerText || n.textContent).slice(0, 120);
	}
	function visible(n) { var r = n.getBoundingClientRect(); return r.width > 0 || r.height > 0; }

	/** Misma estrategia que el widget: selector → XPath → id de Elementor → texto. */
	function resolveAnchor(doc, a) {
		if (!a || typeof a !== 'object') return null;
		var tag = typeof a.tag === 'string' && /^[a-z][a-z0-9-]{0,30}$/i.test(a.tag) ? a.tag.toLowerCase() : '';
		var text = typeof a.text === 'string' ? a.text : '';
		var bySel = null, byX = null;
		try { bySel = a.selector ? doc.querySelector(a.selector) : null; } catch (e) {}
		if (bySel && (!text || elText(bySel) === text) && visible(bySel)) return bySel;
		try { byX = a.xpath ? doc.evaluate(a.xpath, doc, null, 9, null).singleNodeValue : null; } catch (e2) {}
		if (byX && (!text || elText(byX) === text) && visible(byX)) return byX;
		if (a.eid && /^[a-z0-9]{1,12}$/i.test(a.eid)) {
			var w = doc.querySelector('.elementor-element[data-id="' + a.eid + '"]');
			if (w && visible(w)) {
				var inner = tag ? w.querySelectorAll(tag) : [];
				for (var j = 0; j < inner.length; j++) {
					if (visible(inner[j]) && (!text || elText(inner[j]) === text)) return inner[j];
				}
				return w;
			}
		}
		if (text.length >= 3 && tag) {
			var c = doc.getElementsByTagName(tag);
			for (var i = 0; i < c.length && i < 3000; i++) {
				if (elText(c[i]) === text && visible(c[i])) return c[i];
			}
		}
		if (bySel && visible(bySel)) return bySel;
		if (byX && visible(byX)) return byX;
		return null;
	}

	function initPreview(box) {
		var cfg;
		try { cfg = JSON.parse(box.getAttribute('data-pau-preview')); } catch (e) { return; }
		var stage = box.querySelector('.pau-preview-stage');
		var frame = box.querySelector('iframe');
		var status = box.querySelector('.pau-preview-status');
		var say = function (msg, kind) { status.textContent = msg; status.className = 'pau-preview-status' + (kind ? ' is-' + kind : ''); };

		frame.style.width = cfg.w + 'px';
		frame.style.height = cfg.h + 'px';
		// Se muestra a escala y recortado en altura (MAXH px en pantalla) para no empujar la conversación.
		var MAXH = 440, scale = 1, visibleH = cfg.h;
		var fit = function () {
			scale = Math.min(1, (box.clientWidth - 24) / cfg.w);
			frame.style.transform = 'scale(' + scale + ')';
			// Móvil y tablet: el marco no ocupa todo el ancho; se centra.
			stage.style.width = Math.round(cfg.w * scale) + 'px';
			visibleH = Math.min(cfg.h, MAXH / scale);
			stage.style.height = Math.round(visibleH * scale) + 'px';
		};
		fit();
		if (window.ResizeObserver) { new ResizeObserver(fit).observe(box); } else { window.addEventListener('resize', fit); }

		var timer = setTimeout(function () { say(t('The page is taking a while to respond…')); }, 8000);
		frame.addEventListener('load', function () {
			clearTimeout(timer);
			var doc, win;
			try { doc = frame.contentDocument; win = frame.contentWindow; if (!doc || !doc.body) throw new Error(); } catch (e) {
				say(t('This site does not allow itself to be shown inside the panel. Use "View on site".'), 'warn');
				return;
			}
			// Algunas webs ocultan cualquier elemento ajeno fuera de <body>: todo con !important y dentro de body.
			var css = function (el, props) { for (var k in props) el.style.setProperty(k, String(props[k]), 'important'); };
			var bodyOffset = function () {
				var b = doc.body, cs = win.getComputedStyle(b);
				if (cs.position === 'static' && cs.transform === 'none') return { x: 0, y: 0 };
				var br = b.getBoundingClientRect();
				return { x: br.left + win.scrollX, y: br.top + win.scrollY };
			};
			var place = function () {
				var old = doc.getElementById('pau-preview-pin');
				if (old) old.remove();
				var hl = doc.getElementById('pau-preview-hl');
				if (hl) hl.remove();
				var a = cfg.anchor || {};
				var el = resolveAnchor(doc, a);
				var x, y, approx = false;
				if (el) {
					var r = el.getBoundingClientRect();
					var sx = win.scrollX, sy = win.scrollY;
					x = r.left + sx + (+a.rx || 0) * r.width;
					y = r.top + sy + (+a.ry || 0) * r.height;
					var box2 = doc.createElement('div');
					box2.id = 'pau-preview-hl';
					var o1 = bodyOffset();
					css(box2, { position: 'absolute', display: 'block', visibility: 'visible', opacity: 1, 'z-index': 2147483646, 'pointer-events': 'none', border: '2px solid #5a2fd6', 'border-radius': '6px', 'box-shadow': '0 0 0 4000px rgba(31,29,43,.18)', margin: 0, padding: 0, 'box-sizing': 'border-box',
						left: (r.left + sx - 4 - o1.x) + 'px', top: (r.top + sy - 4 - o1.y) + 'px', width: (r.width + 8) + 'px', height: (r.height + 8) + 'px' });
					doc.body.appendChild(box2);
				} else if (a.abs && a.abs.dw) {
					approx = true;
					x = (+a.abs.x || 0) * (cfg.w / a.abs.dw);
					y = +a.abs.y || 0;
				} else {
					say(t('The element was not found in the current version of the page (it may have been changed).'), 'warn');
					return;
				}
				var pin = doc.createElement('div');
				pin.id = 'pau-preview-pin';
				pin.textContent = cfg.number;
				var o2 = bodyOffset();
				css(pin, { position: 'absolute', display: 'flex', visibility: 'visible', opacity: approx ? 0.85 : 1, 'z-index': 2147483647, 'pointer-events': 'none', width: '34px', height: '34px', margin: '-34px 0 0 0', padding: 0,
					'border-radius': '50% 50% 50% 4px', 'align-items': 'center', 'justify-content': 'center', font: '700 14px/1 system-ui,sans-serif',
					'box-shadow': '3px 3px 0 #ffd95e,0 4px 14px rgba(0,0,0,.3)', background: cfg.done ? '#dff3e9' : '#1f1d2b', color: cfg.done ? '#2f9e6a' : '#fff',
					outline: approx ? '2px dashed #ffd95e' : 'none', 'outline-offset': '3px', transform: 'none',
					left: Math.round(x - o2.x) + 'px', top: Math.round(y - o2.y) + 'px' });
				doc.body.appendChild(pin);
				win.scrollTo(0, Math.max(0, y - visibleH * 0.45));
				say(approx ? t('The element no longer exists: the dot marks the approximate position where the comment was made.') : '', approx ? 'warn' : '');
			};
			// Espera a fuentes e imágenes perezosas para que la posición sea estable.
			place();
			setTimeout(place, 900);
			setTimeout(place, 2500);
		});
		frame.src = cfg.src;
	}
	var previews = document.querySelectorAll('[data-pau-preview]');
	for (var pi = 0; pi < previews.length; pi++) initPreview(previews[pi]);

	document.addEventListener('keydown', function (e) {
		var t = e.target;
		var typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);

		/* Ctrl/⌘ + Enter en la respuesta: enviar. */
		if (typing && t.hasAttribute('data-pau-submit') && e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
			e.preventDefault();
			var def = t.form && t.form.querySelector('[data-pau-default]');
			if (t.form && t.value.trim()) { t.form.requestSubmit ? t.form.requestSubmit(def || undefined) : t.form.submit(); }
			return;
		}
		if (typing || e.metaKey || e.ctrlKey || e.altKey) return;

		/* «/» busca; ← → recorren los pendientes en el detalle. */
		var target = document.querySelector('[data-pau-key="' + (e.key === '/' ? '/' : e.key) + '"]');
		if (!target) return;
		e.preventDefault();
		if (target.tagName === 'A') { window.location.href = target.href; } else { target.focus(); }
	});
})();
