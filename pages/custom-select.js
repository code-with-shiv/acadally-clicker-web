class CustomSelect {
  constructor(native) {
    this.native = native;
    this._isOpen = false;
    this._build();
    this._hookNative();
    this._observe();
    this._bindEvents();
    this._sync();
  }

  _build() {
    const wrap = document.createElement('div');
    wrap.className = 'cs-wrap';
    if (this.native.classList.contains('no-drag')) wrap.classList.add('no-drag');

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'cs-trigger';

    const text = document.createElement('span');
    text.className = 'cs-value';

    const arrow = document.createElement('span');
    arrow.className = 'cs-arrow';
    arrow.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#6166AE" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>`;

    trigger.appendChild(text);
    trigger.appendChild(arrow);

    const list = document.createElement('div');
    list.className = 'cs-list';

    wrap.appendChild(trigger);
    wrap.appendChild(list);

    this.native.parentNode.insertBefore(wrap, this.native);
    wrap.appendChild(this.native);
    this.native.style.cssText = 'position:absolute;opacity:0;pointer-events:none;width:0;height:0;overflow:hidden;';

    this.wrap = wrap;
    this.trigger = trigger;
    this.text = text;
    this.list = list;
  }

  _sync() {
    const sel = this.native;
    this.wrap.classList.toggle('cs-disabled', sel.disabled);
    this.trigger.disabled = sel.disabled;
    if (sel.disabled) this._close();

    const opt = sel.options[sel.selectedIndex];
    this.text.textContent = opt ? opt.text : '';
    this.text.classList.toggle('cs-placeholder', !opt || !opt.value);

    this.list.innerHTML = '';
    Array.from(sel.options).forEach(option => {
      const item = document.createElement('div');
      item.className = 'cs-option';
      if (option.value && option.value === sel.value) item.classList.add('cs-selected');
      item.textContent = option.text;
      item.dataset.value = option.value;
      item.addEventListener('mousedown', (e) => {
        e.preventDefault();
        this.native.value = option.value;
        this._syncValue();
        this._close();
        this.native.dispatchEvent(new Event('change', { bubbles: true }));
      });
      this.list.appendChild(item);
    });
  }

  _syncValue() {
    const sel = this.native;
    const opt = sel.options[sel.selectedIndex];
    this.text.textContent = opt ? opt.text : '';
    this.text.classList.toggle('cs-placeholder', !opt || !opt.value);
    this.list.querySelectorAll('.cs-option').forEach((item, i) => {
      const o = sel.options[i];
      item.classList.toggle('cs-selected', !!o && !!o.value && o.value === sel.value);
    });
  }

  _hookNative() {
    const self = this;
    const sel = this.native;

    const valueDesc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
    Object.defineProperty(sel, 'value', {
      get() { return valueDesc.get.call(this); },
      set(v) { valueDesc.set.call(this, v); self._syncValue(); },
      configurable: true
    });

    const disabledDesc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'disabled');
    if (disabledDesc) {
      Object.defineProperty(sel, 'disabled', {
        get() { return disabledDesc.get.call(this); },
        set(v) {
          disabledDesc.set.call(this, v);
          self.wrap.classList.toggle('cs-disabled', v);
          self.trigger.disabled = v;
          if (v) self._close();
        },
        configurable: true
      });
    }
  }

  _observe() {
    const observer = new MutationObserver(() => this._sync());
    observer.observe(this.native, { childList: true, subtree: true });
  }

  _bindEvents() {
    this.trigger.addEventListener('click', () => {
      if (this.native.disabled) return;
      this._isOpen ? this._close() : this._open();
    });

    document.addEventListener('click', (e) => {
      if (!this.wrap.contains(e.target)) this._close();
    }, true);

    this.trigger.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this._close();
      if ((e.key === 'Enter' || e.key === ' ') && !this.native.disabled) {
        e.preventDefault();
        this._isOpen ? this._close() : this._open();
      }
    });
  }

  _open() {
    document.querySelectorAll('.cs-wrap.cs-open').forEach(w => w.classList.remove('cs-open'));
    this.wrap.classList.add('cs-open');
    this._isOpen = true;
  }

  _close() {
    this.wrap.classList.remove('cs-open');
    this._isOpen = false;
  }
}

document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('select.form-select').forEach(sel => new CustomSelect(sel));
});
