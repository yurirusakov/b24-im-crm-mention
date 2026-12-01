(function () {
	'use strict';

	if (window.YritImCrmMention)
	{
		return;
	}

	// Поля ввода нового (im.v2) и старого мессенджера
	var TEXTAREA_SELECTOR = [
		'textarea.bx-im-textarea__element',
		'textarea.bx-messenger-textarea-input',
		'.bx-im-textarea textarea',
		'.bx-messenger-textarea textarea'
	].join(',');

	var DEFAULT_PLACEHOLDER_PREFIX = 'Нажмите @ или +';
	var PLACEHOLDER = 'Нажмите @ или +, чтобы упомянуть человека или чат, а % для упоминания сделки, лида или смарт-процесса';

	var PANEL_SELECTOR = '.bx-im-send-panel__container, .bx-im-textarea__container, .bx-messenger-textarea';

	var AVATAR_COLORS = {
		1: '#ffa900',
		2: '#2fc6f6',
		dynamic: '#9985dd'
	};

	var FOOTER_HTML = '<div class="yrit-im-crm-mention-footer">'
		+ '<span class="yrit-im-crm-mention-hint"><span class="yrit-im-crm-mention-key">&uarr;&darr;</span> для переключения</span>'
		+ '<span class="yrit-im-crm-mention-hint"><span class="yrit-im-crm-mention-key">Enter</span> для выбора</span>'
		+ '<span class="yrit-im-crm-mention-hint"><span class="yrit-im-crm-mention-key">Esc</span> для отмены</span>'
		+ '</div>';

	// До 5 слов через одиночный пробел; двойной пробел или перенос строки закрывает подсказку
	var TRIGGER_REGEXP = /(^|\s)%((?:[^\s%]+(?: [^\s%]+){0,4} ?)?)$/;
	var MAX_QUERY_LENGTH = 100;
	var DEBOUNCE_MS = 250;
	var MIN_QUERY_LENGTH = 2;

	var state = {
		textarea: null,
		start: 0,
		query: '',
		items: [],
		active: 0,
		popup: null,
		timer: null,
		requestId: 0
	};

	function escapeHtml(value)
	{
		return String(value)
			.replace(/&/g, '&amp;')
			.replace(/</g, '&lt;')
			.replace(/>/g, '&gt;')
			.replace(/"/g, '&quot;');
	}

	function sanitizeForBbCode(value)
	{
		return String(value).replace(/\[/g, '(').replace(/]/g, ')').replace(/\s+/g, ' ').trim();
	}

	function toAbsoluteUrl(url)
	{
		try
		{
			return new URL(url, window.location.origin).href;
		}
		catch (e)
		{
			return url;
		}
	}

	function getTrigger(textarea)
	{
		if (textarea.selectionStart !== textarea.selectionEnd)
		{
			return null;
		}

		var before = textarea.value.slice(0, textarea.selectionStart);
		var match = before.match(TRIGGER_REGEXP);
		if (!match || match[2].length > MAX_QUERY_LENGTH)
		{
			return null;
		}

		return {
			start: before.length - match[2].length - 1,
			query: match[2]
		};
	}

	function ensurePopup()
	{
		if (!state.popup)
		{
			state.popup = document.createElement('div');
			state.popup.className = 'yrit-im-crm-mention-popup';
			state.popup.addEventListener('mousedown', function (event) {
				event.preventDefault();
				var node = event.target.closest('[data-index]');
				if (node)
				{
					select(parseInt(node.getAttribute('data-index'), 10));
				}
			});
			document.body.appendChild(state.popup);
		}

		return state.popup;
	}

	function positionPopup()
	{
		var panel = state.textarea.closest(PANEL_SELECTOR) || state.textarea;
		var rect = panel.getBoundingClientRect();
		var popup = state.popup;
		popup.style.left = Math.max(8, rect.left) + 'px';
		popup.style.bottom = (window.innerHeight - rect.top + 6) + 'px';
		popup.style.top = 'auto';
	}

	function getAvatarColor(entityTypeId)
	{
		return AVATAR_COLORS[entityTypeId] || AVATAR_COLORS.dynamic;
	}

	function renderItem(item, index)
	{
		var subtitle = item.typeName + (item.categoryName ? ' · ' + item.categoryName : '');
		var letter = String(item.title).trim().charAt(0).toUpperCase() || '#';

		return '<div class="yrit-im-crm-mention-item'
			+ (index === state.active ? ' yrit-im-crm-mention-item--active' : '')
			+ '" data-index="' + index + '">'
			+ '<div class="yrit-im-crm-mention-avatar" style="background-color: ' + getAvatarColor(item.entityTypeId) + '">'
			+ escapeHtml(letter)
			+ '</div>'
			+ '<div class="yrit-im-crm-mention-info">'
			+ '<div class="yrit-im-crm-mention-title" title="' + escapeHtml(item.title) + '">' + escapeHtml(item.title) + '</div>'
			+ '<div class="yrit-im-crm-mention-subtitle">' + escapeHtml(subtitle) + '</div>'
			+ '</div>'
			+ '</div>';
	}

	function render(message)
	{
		var popup = ensurePopup();
		var content = message
			? '<div class="yrit-im-crm-mention-empty">' + escapeHtml(message) + '</div>'
			: state.items.map(renderItem).join('');

		popup.innerHTML = '<div class="yrit-im-crm-mention-list">' + content + '</div>' + FOOTER_HTML;
		popup.style.display = 'block';
		positionPopup();

		var activeNode = popup.querySelector('.yrit-im-crm-mention-item--active');
		if (activeNode)
		{
			activeNode.scrollIntoView({block: 'nearest'});
		}
	}

	function close()
	{
		clearTimeout(state.timer);
		state.requestId++;
		state.items = [];
		state.textarea = null;
		if (state.popup)
		{
			state.popup.style.display = 'none';
		}
	}

	function isOpen()
	{
		return !!(state.textarea && state.popup && state.popup.style.display !== 'none');
	}

	function search(query)
	{
		var requestId = ++state.requestId;

		BX.ajax.runAction('yrit:imcrmmention.mention.search', {data: {query: query}})
			.then(function (response) {
				if (requestId !== state.requestId || !state.textarea)
				{
					return;
				}
				state.items = (response.data && response.data.items) || [];
				state.active = 0;
				render(state.items.length ? null : 'Ничего не найдено');
			})
			.catch(function () {
				if (requestId === state.requestId && state.textarea)
				{
					state.items = [];
					render('Ошибка поиска');
				}
			});
	}

	function setTextareaValue(textarea, value, caret)
	{
		var setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
		setter.call(textarea, value);
		textarea.setSelectionRange(caret, caret);
		textarea.dispatchEvent(new Event('input', {bubbles: true}));
	}

	function select(index)
	{
		var item = state.items[index];
		var textarea = state.textarea;
		if (!item || !textarea)
		{
			return;
		}

		var label = sanitizeForBbCode(item.typeName) + ': ' + sanitizeForBbCode(item.title);
		var mention = '[URL=' + toAbsoluteUrl(item.url) + ']' + label + '[/URL] ';
		var value = textarea.value;
		var end = textarea.selectionStart;
		var start = state.start;

		close();
		setTextareaValue(textarea, value.slice(0, start) + mention + value.slice(end), start + mention.length);
		textarea.focus();
	}

	function onInput(event)
	{
		var textarea = event.target;
		if (!(textarea instanceof HTMLTextAreaElement) || !textarea.matches(TEXTAREA_SELECTOR))
		{
			return;
		}

		var trigger = getTrigger(textarea);
		if (!trigger)
		{
			close();

			return;
		}

		state.textarea = textarea;
		state.start = trigger.start;
		state.query = trigger.query;

		clearTimeout(state.timer);
		var query = trigger.query.trim();
		if (query.length < MIN_QUERY_LENGTH && !/^\d+$/.test(query))
		{
			state.requestId++;
			state.items = [];
			render('Введите название или номер элемента CRM');

			return;
		}

		state.timer = setTimeout(function () {
			search(query);
		}, DEBOUNCE_MS);
	}

	function onKeyDown(event)
	{
		if (!isOpen() || event.target !== state.textarea)
		{
			return;
		}

		var handled = true;
		switch (event.key)
		{
			case 'ArrowDown':
				if (state.items.length)
				{
					state.active = (state.active + 1) % state.items.length;
					render();
				}
				break;
			case 'ArrowUp':
				if (state.items.length)
				{
					state.active = (state.active - 1 + state.items.length) % state.items.length;
					render();
				}
				break;
			case 'Enter':
			case 'Tab':
				if (state.items.length)
				{
					select(state.active);
				}
				else
				{
					handled = false;
				}
				break;
			case 'Escape':
				close();
				break;
			default:
				handled = false;
		}

		if (handled)
		{
			event.preventDefault();
			event.stopImmediatePropagation();
		}
	}

	function updatePlaceholders()
	{
		document.querySelectorAll(TEXTAREA_SELECTOR).forEach(function (textarea) {
			var current = textarea.getAttribute('placeholder') || '';
			if (current !== PLACEHOLDER && current.indexOf(DEFAULT_PLACEHOLDER_PREFIX) === 0)
			{
				textarea.setAttribute('placeholder', PLACEHOLDER);
			}
		});
	}

	var placeholderFrame = null;
	function schedulePlaceholderUpdate()
	{
		if (placeholderFrame === null)
		{
			placeholderFrame = requestAnimationFrame(function () {
				placeholderFrame = null;
				updatePlaceholders();
			});
		}
	}

	function observePlaceholders()
	{
		updatePlaceholders();
		new MutationObserver(schedulePlaceholderUpdate).observe(document.body, {
			childList: true,
			subtree: true,
			attributes: true,
			attributeFilter: ['placeholder']
		});
	}

	if (document.body)
	{
		observePlaceholders();
	}
	else
	{
		document.addEventListener('DOMContentLoaded', observePlaceholders);
	}

	document.addEventListener('input', onInput, true);
	document.addEventListener('keydown', onKeyDown, true);
	document.addEventListener('focusout', function (event) {
		if (event.target === state.textarea)
		{
			setTimeout(function () {
				if (state.textarea && document.activeElement !== state.textarea)
				{
					close();
				}
			}, 150);
		}
	}, true);
	window.addEventListener('resize', function () {
		if (isOpen())
		{
			positionPopup();
		}
	});

	window.YritImCrmMention = {close: close};
})();
