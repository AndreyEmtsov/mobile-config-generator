// In-app cards UI layer: template, add/duplicate/delete, visibility, auto-fields

function targetingLabelFromCard(card) {
  const type = card?.querySelector?.("[data-f='targeting']")?.value || "true";
  if (type === "true") return "true";
  if (type === "geo_country_positive") {
    const ids = (card.querySelector("[data-f='geoIds']")?.value || "").trim();
    return ids ? `geo [${ids}]` : "geo";
  }
  if (type === "segment_negative") return "NOT segment";
  if (type === "operation") {
    const sys = (card.querySelector("[data-f='opSystemName']")?.value || "").trim();
    return sys ? `operation [${sys}]` : "operation";
  }
  if (type === "visit") {
    const kind = (card.querySelector("[data-f='visitKind']")?.value || "lte").trim();
    const value = (card.querySelector("[data-f='visitValue']")?.value || "").trim();
    const sign = kind === "gte" ? "≥" : "≤";
    return value ? `visit.${kind} [${sign}${value}]` : `visit.${kind} [${sign}]`;
  }
  if (type === "push_reactivation") return "push reactivation";
  return type;
}

function formLabelFromCard(card) {
  const formType = card?.querySelector?.("input[type='radio'][data-f='formType']:checked")?.value || "modal";
  if (formType !== "snackbar") return "modal";
  const pos = card?.querySelector?.("input[type='radio'][data-f='snackbarPos']:checked")?.value || "top";
  return `snackbar.${pos}`;
}

function ensureInappHiddenDefaults(card) {
  if (!card) return;
  if (!card.dataset.sdkMin) card.dataset.sdkMin = "8";
  if (!card.dataset.sdkMax) card.dataset.sdkMax = "null";
  if (!card.dataset.closeHidden) card.dataset.closeHidden = "false";
}

function setSdkVersionOnCard(card, { min, max }) {
  if (!card) return;
  card.dataset.sdkMin = String(Number.isFinite(Number(min)) ? Number(min) : 8);
  card.dataset.sdkMax = (max == null || String(max).trim() === "null" || String(max).trim() === "")
    ? "null"
    : String(Number.isFinite(Number(max)) ? Number(max) : max);
}

function applySdkAutofillForTargeting(card) {
  if (!card) return;
  ensureInappHiddenDefaults(card);
  const type = card.querySelector("[data-f='targeting']")?.value || "true";
  // visit and push_reactivation require SDK 9+
  if (type === "visit" || type === "push_reactivation") {
    setSdkVersionOnCard(card, { min: 9, max: null });
    return;
  }
  setSdkVersionOnCard(card, { min: 8, max: null });
}

function applySdkAutofillForPayloadPreset(card, presetId) {
  if (!card) return;
  const id = String(presetId || "");
  // Personalization presets require SDK 11
  if (id === "perso_quiz" || id === "perso_wheel" || id === "perso_promo") {
    setSdkVersionOnCard(card, { min: 11, max: 11 });
  }
}

function getSdkVersionFromCard(card) {
  ensureInappHiddenDefaults(card);
  const min = Number(card.dataset.sdkMin || "8");
  const maxRaw = String(card.dataset.sdkMax ?? "null").trim();
  const max = (maxRaw === "null" || maxRaw === "") ? null : Number(maxRaw);
  return {
    min: Number.isFinite(min) ? min : 8,
    max: Number.isFinite(max) ? max : null,
  };
}

function getCloseButtonFromCard(card, defaults) {
  const d = defaults || {};
  ensureInappHiddenDefaults(card);
  const color = String(card?.dataset?.closeColor || d.color || "#000000");
  const lineWidth = Number(card?.dataset?.closeLineWidth || d.lineWidth || 5);
  const size = Number(card?.dataset?.closeSize || d.size || 30);
  const top = Number(card?.dataset?.closeTop || d.top || 0.2);
  const right = Number(card?.dataset?.closeRight || d.right || 0.2);

  return {
    color,
    lineWidth: Number.isFinite(lineWidth) ? clamp(lineWidth, 1, 16) : 5,
    size: Number.isFinite(size) ? clamp(size, 16, 64) : 30,
    top: Number.isFinite(top) ? clamp(top, 0, 0.2) : 0.2,
    right: Number.isFinite(right) ? clamp(right, 0, 0.2) : 0.2,
  };
}

function randomizeCloseButton(card) {
  if (!card) return;
  card.dataset.closeColor = randHexColor();
  card.dataset.closeLineWidth = String(randInt(1, 16));
  const s = randInt(16, 64);
  card.dataset.closeSize = String(s);
  card.dataset.closeTop = String(randFloat(0, 0.1, 3));
  card.dataset.closeRight = String(randFloat(0, 0.1, 3));
}

function closeEyeSvg(isHidden) {
  return isHidden
    ? `<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M3 3l18 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      </svg>`
    : `<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="2"/>
      </svg>`;
}

function openInNewSvg() {
  return `<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M14 3h7v7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M21 3l-9 9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M10 7H7a4 4 0 0 0-4 4v6a4 4 0 0 0 4 4h6a4 4 0 0 0 4-4v-3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`;
}

function getPayloadPresetText(presetId) {
  const id = String(presetId || "");
  if (id === "perso_quiz") {
    return `{
  "baseUrl": "https://inapp.local/quiz",
  "contentUrl": "https://api-staging.mindbox.ru/mobile/byendpoint/webview/stable/inapp.html",
  "$type": "webview",
  "params": {
    "wizardId": "6499827a-0881-4382-9138-8c962cf60ecf",
    "popUpEndpointId": "Mpush-test.inapp-quiz-migration"
  }
}`;
  }
  if (id === "perso_wheel") {
    return `{
  "baseUrl": "https://inapp.local/quiz",
  "contentUrl": "https://api-staging.mindbox.ru/mobile/byendpoint/webview/perso.html",
  "$type": "webview",
  "params": {
    "popUpId": "126101",
    "popUpEndpointId": "Mpush-test.personalization.mindbox.ru"
  }
}`;
  }
  if (id === "perso_promo") {
    return `{
  "baseUrl": "https://inapp.local/quiz",
  "contentUrl": "https://api-staging.mindbox.ru/mobile/byendpoint/webview/perso.html",
  "$type": "webview",
  "params": {
    "popUpId": "122701",
    "popUpEndpointId": "Mpush-test.alone-popup"
  }
}`;
  }
  return "";
}

function inappCardTemplate(id) {
  const defaultCloseColor = (id === "1" || id === "2") ? "#FFFFFF" : "#000000";
  const defaultCloseLineWidth = (id === "1" || id === "2") ? 15 : 5;
  return `
  <details class="inappCard" data-inapp-id="${id}" data-sdk-min="8" data-sdk-max="null" data-close-hidden="false" data-close-color="${defaultCloseColor}" data-close-line-width="${defaultCloseLineWidth}" open>
    <summary class="inappSummary">
      <button type="button" class="dragHandle" data-action="drag" title="Drag to reorder" aria-label="Drag to reorder">⋮⋮</button>
      <div class="inappTitle">
        <strong>ID ${id}</strong>
      </div>
      <div class="inappActions">
        <button type="button" data-action="duplicate">Duplicate</button>
        <button type="button" data-action="delete" class="danger">Delete</button>
      </div>
    </summary>

    <div class="section">

      <div class="row">
        <label>isPriority</label>
        <div class="segmented" role="radiogroup" aria-label="isPriority">
          <input id="prio_${id}_false" type="radio" name="prio_${id}" data-f="isPriority" value="false" checked />
          <label for="prio_${id}_false">false</label>
          <input id="prio_${id}_true" type="radio" name="prio_${id}" data-f="isPriority" value="true" />
          <label for="prio_${id}_true">true</label>
        </div>
      </div>

      <div class="row">
        <label>delayTime</label>
        <div class="segmented segmented--delay" role="radiogroup" aria-label="delayTime">
          <input id="delay_${id}_null" type="radio" name="delay_${id}" data-f="delayMode" value="null" checked />
          <label for="delay_${id}_null">null</label>
          <input id="delay_${id}_sec" type="radio" name="delay_${id}" data-f="delayMode" value="sec" />
          <label for="delay_${id}_sec" class="delaySecSeg">
            <input class="delaySecInput" data-f="delaySec" type="number" min="0" value="5" />
            <span class="hint monoHint delaySecHint">sec</span>
          </label>
        </div>
      </div>

      <div class="row">
        <label>frequency</label>
        <div class="segmented segmented--freq" role="radiogroup" aria-label="frequency">
          <input id="freq_${id}_lifetime" type="radio" name="freq_${id}" data-f="frequency" value="lifetime_once" checked />
          <label for="freq_${id}_lifetime">lifetime</label>
          <input id="freq_${id}_session" type="radio" name="freq_${id}" data-f="frequency" value="session_once" />
          <label for="freq_${id}_session">session</label>
          <input id="freq_${id}_periodic" type="radio" name="freq_${id}" data-f="frequency" value="periodic_seconds" />
          <label for="freq_${id}_periodic" class="freqSecSeg">
            <input class="freqSecInput" data-f="periodicValue" type="number" min="1" value="100" />
            <span class="hint monoHint freqSecHint">sec</span>
          </label>
        </div>
      </div>
    </div>

    <div class="section">

      <div class="row">
        <label>targeting</label>
        <select data-f="targeting">
          <option value="true">true</option>
          <option value="geo_country_positive">geo (дефолт: Россия)</option>
          <option value="segment_negative">NOT segment (дефолт: НЕ «Никого нет»)</option>
          <option value="operation">operation</option>
          <option value="visit">visit</option>
          <option value="push_reactivation">push reactivation</option>
        </select>
      </div>

      <div class="row onlyGeo">
        <label>country ids</label>
        <input data-f="geoIds" type="text" value="2017370" />
        <span class="hint commentHint">вводи через запятую</span>
      </div>

      <div class="row onlySegment">
        <label>segment ids</label>
        <div class="fieldGroup">
          <input data-f="segExt" type="text" value="648f11ff-053f-4de1-a94b-5b50945e961a" />
          <span class="hint commentHint">ExternalId</span>
        </div>
        <div class="fieldGroup">
          <input data-f="segInt" type="text" value="43" />
          <span class="hint commentHint">InternalId</span>
        </div>
      </div>

      <div class="row onlyOperation">
        <label>operation</label>
        <div class="fieldGroup">
          <input data-f="opSystemName" type="text" value="test${id}" />
          <span class="hint commentHint">systemName</span>
        </div>
        <div class="fieldGroup">
          <input data-f="opInternalId" type="text" value="777" />
          <span class="hint commentHint">internalId</span>
        </div>
      </div>

      <div class="row onlyVisit">
        <label>visit</label>
        <div class="fieldGroup">
          <select data-f="visitKind">
            <option value="gte" selected>gte (≥)</option>
            <option value="lte">lte (≤)</option>
          </select>
          <span class="hint commentHint">kind</span>
        </div>
        <div class="fieldGroup">
          <input data-f="visitValue" type="number" min="0" value="1" />
          <span class="hint commentHint">value</span>
        </div>
      </div>
    </div>

    <div class="section">

      <div class="row">
        <label>$type</label>
        <div class="segmented" role="radiogroup" aria-label="$type">
          <input id="type_${id}_modal" type="radio" name="type_${id}" data-f="formType" value="modal" checked />
          <label for="type_${id}_modal">modal</label>
          <input id="type_${id}_snackbar" type="radio" name="type_${id}" data-f="formType" value="snackbar" />
          <label for="type_${id}_snackbar">snackbar</label>
        </div>
      </div>

      <div class="row onlySnackbar">
        <label>snackbar position</label>
        <div class="fieldGroup">
          <div class="segmented" role="radiogroup" aria-label="snackbar position">
            <input id="pos_${id}_top" type="radio" name="pos_${id}" data-f="snackbarPos" value="top" checked />
            <label for="pos_${id}_top">top</label>
            <input id="pos_${id}_bottom" type="radio" name="pos_${id}" data-f="snackbarPos" value="bottom" />
            <label for="pos_${id}_bottom">bottom</label>
          </div>
          <span class="hint monoHint" style="flex: 0 0 auto;">отступы</span>
          <label class="switch switch--sm" title="отступы">
            <input data-f="snackbarMargins" type="checkbox" />
            <span class="slider"></span>
          </label>
        </div>
      </div>

      <div class="row">
        <label>imageUrl</label>
        <div class="fieldGroup">
          <input data-f="imageUrl" data-auto="true" type="text" value="${pickImage(id, { formLabel: "modal", targetingLabel: "true" })}" />
          <button type="button" class="iconBtn tiny" data-action="auto_image" title="Auto image">↺</button>
          <button type="button" class="iconBtn openBtn" data-action="open_image" title="Open image URL">${openInNewSvg()}</button>
        </div>
      </div>

      <div class="row onlyRedirect">
        <label>redirectUrl</label>
        <div class="fieldGroup">
          <input data-f="redirectUrl" data-auto="true" type="text" value="${pickRedirect(id)}" />
          <button type="button" class="iconBtn tiny" data-action="auto_redirect" title="Auto redirectUrl">↺</button>
          <button type="button" class="iconBtn openBtn" data-action="open_redirect" title="Open redirect URL">${openInNewSvg()}</button>
        </div>
      </div>

      <div class="row onlyRedirect">
        <label>intentPayload</label>
        <div class="fieldGroup">
          <select data-f="payloadMode" style="max-width: 180px;">
            <option value="string">string</option>
            <option value="json">json</option>
            <option value="json" data-preset="perso_quiz">perso (quiz)</option>
            <option value="json" data-preset="perso_wheel">perso (wheel of fortune)</option>
            <option value="json" data-preset="perso_promo">perso (promo code)</option>
          </select>
          <span class="hint payloadJsonHint">вводи без экранирования</span>
        </div>
      </div>

      <div class="row onlyRedirect">
        <label></label>
        <textarea data-f="payload" data-auto="true">${randomPromoCode(id)}</textarea>
      </div>

      <div class="row">
        <label>closeButton</label>
        <button type="button" class="iconBtn" data-action="random_close" title="Random адекватный крестик (color/lineWidth/size/margins)">⟳ Random</button>
        <button type="button" class="iconBtn onlySnackbar closeVisBtn" data-action="toggle_close" aria-pressed="false" title="Показать/скрыть крестик">${closeEyeSvg(false)}</button>
      </div>
    </div>
  </details>
  `;
}

function getInappCards() {
  return Array.from(document.querySelectorAll(".inappCard"));
}

function updateInappDeleteButtonsState() {
  const cards = getInappCards();
  const disable = cards.length <= 1;
  cards.forEach((card) => {
    const btn = card.querySelector("button[data-action='delete']");
    if (!btn) return;
    btn.disabled = disable;
    btn.setAttribute("aria-disabled", disable ? "true" : "false");
  });
}

function nextInappId() {
  const ids = getInappCards()
    .map(c => Number(String(c.dataset.inappId || "").trim()))
    .filter(n => Number.isFinite(n) && n > 0);
  const max = ids.length ? Math.max(...ids) : 0;
  return String(max + 1);
}

function createInappCardWithId(id, { afterCard = null } = {}) {
  const root = el("inappsRoot");
  const html = inappCardTemplate(id);
  if (afterCard) afterCard.insertAdjacentHTML("afterend", html);
  else root.insertAdjacentHTML("beforeend", html);
  return root.querySelector(`.inappCard[data-inapp-id="${CSS.escape(id)}"]`);
}

function cardValues(card) {
  const get = (sel) => card.querySelector(sel)?.value;
  const getAuto = (sel) => card.querySelector(sel)?.dataset?.auto === "true";
  const getChecked = (sel) => !!card.querySelector(sel)?.checked;
  const getRadio = (sel) => card.querySelector(sel)?.value;
  return {
    formType: getRadio("input[type='radio'][data-f='formType']:checked") || "modal",
    snackbarPos: getRadio("input[type='radio'][data-f='snackbarPos']:checked") || "top",
    snackbarMargins: getChecked("[data-f='snackbarMargins']"),
    frequency: getRadio("input[type='radio'][data-f='frequency']:checked") || "lifetime_once",
    periodicValue: get("[data-f='periodicValue']"),
    targeting: get("[data-f='targeting']"),
    geoIds: get("[data-f='geoIds']"),
    segInt: get("[data-f='segInt']"),
    segExt: get("[data-f='segExt']"),
    opSystemName: get("[data-f='opSystemName']"),
    opInternalId: get("[data-f='opInternalId']"),
    visitKind: get("[data-f='visitKind']"),
    visitValue: get("[data-f='visitValue']"),
    isPriority: getRadio("input[type='radio'][data-f='isPriority']:checked") || "false",
    delayMode: getRadio("input[type='radio'][data-f='delayMode']:checked") || "null",
    delaySec: get("[data-f='delaySec']"),
    imageUrl: get("[data-f='imageUrl']"),
    imageUrlAuto: getAuto("[data-f='imageUrl']"),
    redirectUrl: get("[data-f='redirectUrl']"),
    redirectUrlAuto: getAuto("[data-f='redirectUrl']"),
    payloadMode: get("[data-f='payloadMode']"),
    payloadPreset: String(card?.dataset?.payloadPreset || ""),
    payload: card.querySelector("[data-f='payload']")?.value ?? "",
    payloadAuto: getAuto("[data-f='payload']"),
  };
}

function applyCardValues(card, v) {
  const set = (sel, val) => {
    const node = card.querySelector(sel);
    if (!node) return;
    node.value = val;
  };
  const setChecked = (sel, val) => {
    const node = card.querySelector(sel);
    if (!node) return;
    node.checked = !!val;
  };
  const setAuto = (sel, isAuto) => {
    const node = card.querySelector(sel);
    if (!node) return;
    node.dataset.auto = isAuto ? "true" : "false";
  };

  const ft0 = String(v.formType || "modal");
  const ftRadios = card.querySelectorAll("input[type='radio'][data-f='formType']");
  ftRadios.forEach((x) => { x.checked = x.value === ft0; });

  const sp0 = String(v.snackbarPos || "top");
  const spRadios = card.querySelectorAll("input[type='radio'][data-f='snackbarPos']");
  spRadios.forEach((x) => { x.checked = x.value === sp0; });
  setChecked("[data-f='snackbarMargins']", v.snackbarMargins);

  const ft = String(v.frequency || "lifetime_once");
  const fr = card.querySelectorAll("input[type='radio'][data-f='frequency']");
  fr.forEach((x) => { x.checked = x.value === ft; });
  set("[data-f='periodicValue']", v.periodicValue);
  set("[data-f='targeting']", v.targeting);
  set("[data-f='geoIds']", v.geoIds);
  set("[data-f='segInt']", v.segInt);
  set("[data-f='segExt']", v.segExt);
  set("[data-f='opSystemName']", v.opSystemName);
  set("[data-f='opInternalId']", v.opInternalId);
  set("[data-f='visitKind']", v.visitKind);
  set("[data-f='visitValue']", v.visitValue);

  const pr = String(v.isPriority || "false");
  const r = card.querySelectorAll("input[type='radio'][data-f='isPriority']");
  r.forEach((x) => { x.checked = x.value === pr; });

  const dm = String(v.delayMode || "null");
  const dr = card.querySelectorAll("input[type='radio'][data-f='delayMode']");
  dr.forEach((x) => { x.checked = x.value === dm; });
  set("[data-f='delaySec']", v.delaySec);
  set("[data-f='imageUrl']", v.imageUrl);
  setAuto("[data-f='imageUrl']", v.imageUrlAuto);
  set("[data-f='redirectUrl']", v.redirectUrl);
  setAuto("[data-f='redirectUrl']", v.redirectUrlAuto);

  const payloadSel = card.querySelector("[data-f='payloadMode']");
  if (payloadSel) {
    const presetId = String(v.payloadPreset || "");
    if (presetId) {
      const opt = Array.from(payloadSel.options).find((o) => String(o.dataset?.preset || "") === presetId);
      if (opt) opt.selected = true;
      else payloadSel.value = "json";
    } else {
      payloadSel.value = v.payloadMode;
    }
    card.dataset.payloadPreset = presetId;
  }
  const ta = card.querySelector("[data-f='payload']");
  if (ta && typeof v.payload === "string") ta.value = v.payload;
  setAuto("[data-f='payload']", v.payloadAuto);
}

function getInappId(card, fallback = "1") {
  const id = String(card?.dataset?.inappId || "").trim();
  return id || fallback;
}

function addInapp({ afterCard = null, duplicateFromCard = null } = {}) {
  const id = nextInappId();
  const newCard = createInappCardWithId(id, { afterCard });
  if (duplicateFromCard && newCard) {
    const v = cardValues(duplicateFromCard);
    applyCardValues(newCard, v);

    // Copy hidden state (sdkVersion + closeButton)
    newCard.dataset.sdkMin = duplicateFromCard.dataset.sdkMin || "8";
    newCard.dataset.sdkMax = duplicateFromCard.dataset.sdkMax || "null";
    newCard.dataset.closeHidden = duplicateFromCard.dataset.closeHidden || "false";
    if (duplicateFromCard.dataset.closeColor) newCard.dataset.closeColor = duplicateFromCard.dataset.closeColor;
    if (duplicateFromCard.dataset.closeLineWidth) newCard.dataset.closeLineWidth = duplicateFromCard.dataset.closeLineWidth;
    if (duplicateFromCard.dataset.closeSize) newCard.dataset.closeSize = duplicateFromCard.dataset.closeSize;
    if (duplicateFromCard.dataset.closeTop) newCard.dataset.closeTop = duplicateFromCard.dataset.closeTop;
    if (duplicateFromCard.dataset.closeRight) newCard.dataset.closeRight = duplicateFromCard.dataset.closeRight;

    // redirectUrl: if auto, regenerate for new id; if manual, keep copied
    const redirectNode = newCard.querySelector("[data-f='redirectUrl']");
    if (redirectNode && v.redirectUrlAuto) {
      redirectNode.value = pickRedirect(id);
      redirectNode.dataset.auto = "true";
    }
    if (v.imageUrlAuto) {
      const img = newCard.querySelector("[data-f='imageUrl']");
      if (img) img.value = pickImage(id, { targetingLabel: targetingLabelFromCard(newCard), formLabel: formLabelFromCard(newCard) });
    }
    // Re-generate payload for new id if auto (but not for presets)
    if (v.payloadAuto && !v.payloadPreset) {
      const mode = newCard.querySelector("[data-f='payloadMode']")?.value || "string";
      const ta = newCard.querySelector("[data-f='payload']");
      if (ta) ta.value = mode === "json" ? defaultPayloadJson() : randomPromoCode(id);
    }
    if (v.payloadPreset) {
      const ta = newCard.querySelector("[data-f='payload']");
      if (ta) {
        ta.style.height = "auto";
        ta.style.height = `${ta.scrollHeight}px`;
      }
    }
  }
  updateCardVisibility(newCard);
  updateInappDeleteButtonsState();
  scheduleGenerate();
  return newCard;
}

function updateCardVisibility(card) {
  if (!card) return;
  const formTypeRaw = card.querySelector("input[type='radio'][data-f='formType']:checked")?.value || "modal";
  const frequencyType = card.querySelector("input[type='radio'][data-f='frequency']:checked")?.value;
  const targetingType = card.querySelector("[data-f='targeting']")?.value;
  const delayMode = card.querySelector("input[type='radio'][data-f='delayMode']:checked")?.value || "null";

  const id = getInappId(card);
  const redirectNode = card.querySelector("[data-f='redirectUrl']");
  if (redirectNode && redirectNode.dataset.auto === "true") {
    const next = pickRedirect(id);
    if (redirectNode.value !== next) redirectNode.value = next;
  }

  const payloadMode = card.querySelector("[data-f='payloadMode']")?.value || "string";
  card.classList.toggle("payloadIsJson", payloadMode === "json");

  const isPushReactivation = targetingType === "push_reactivation";
  const effectiveFormType = formTypeRaw;

  card.classList.toggle("isSnackbar", effectiveFormType === "snackbar");
  card.classList.toggle("isPeriodic", frequencyType === "periodic_seconds");
  card.classList.toggle("tGeo", targetingType === "geo_country_positive");
  card.classList.toggle("tSegment", targetingType === "segment_negative");
  card.classList.toggle("tOperation", targetingType === "operation");
  card.classList.toggle("tVisit", targetingType === "visit");
  card.classList.toggle("delayNull", delayMode === "null");
  card.classList.toggle("isPushReactivation", isPushReactivation);

  ensureInappHiddenDefaults(card);
  const closeHidden = effectiveFormType === "snackbar" && card.dataset.closeHidden === "true";
  card.classList.toggle("closeHidden", closeHidden);
  const closeBtn = card.querySelector("button[data-action='toggle_close']");
  if (closeBtn) {
    closeBtn.setAttribute("aria-pressed", closeHidden ? "true" : "false");
    closeBtn.innerHTML = closeEyeSvg(closeHidden);
  }

  const img = card.querySelector("[data-f='imageUrl']");
  if (img) {
    const cur = String(img.value || "").trim();
    const next = pickImage(id, { targetingLabel: targetingLabelFromCard(card), formLabel: formLabelFromCard(card) });
    const shouldAuto = img.dataset.auto === "true";
    if (shouldAuto && cur !== next) {
      img.value = next;
      img.dataset.auto = "true";
    }
  }
}
