// In-app cards UI layer: template, add/duplicate/delete, visibility, auto-fields

function getTargetingItems(card) {
  return Array.from(card?.querySelectorAll?.(".targetingItem") || []);
}

function isExclusiveTargeting(type) {
  return type === "true" || type === "push_reactivation";
}

function getTargetingTypeFromItem(item) {
  return item?.querySelector?.("[data-f='targeting']")?.value || "true";
}

function getTargetingMode(card) {
  const stored = card?.dataset?.targetingMode;
  if (stored === "or" || stored === "and") return stored;
  const radio = card?.querySelector?.("input[type='radio'][data-f='targetingMode']:checked");
  if (radio?.value === "or") return "or";
  return "and";
}

function targetingLabelFromItem(item) {
  const type = item?.querySelector?.("[data-f='targeting']")?.value || "true";
  if (type === "true") return "true";
  if (type === "geo_country_positive") {
    const ids = (item.querySelector("[data-f='geoIds']")?.value || "").trim();
    return ids ? `geo [${ids}]` : "geo";
  }
  if (type === "segment_negative") return "NOT segment";
  if (type === "product_id") {
    const value = (item.querySelector("[data-f='productIdValue']")?.value || "").trim();
    return value ? `product id [${value}]` : "product id";
  }
  if (type === "product_segment") return "product segment";
  if (type === "operation") {
    const sys = (item.querySelector("[data-f='opSystemName']")?.value || "").trim();
    return sys ? `operation [${sys}]` : "operation";
  }
  if (type === "visit") {
    const kind = (item.querySelector("[data-f='visitKind']")?.value || "lte").trim();
    const value = (item.querySelector("[data-f='visitValue']")?.value || "").trim();
    const sign = kind === "gte" ? "≥" : "≤";
    return value ? `visit.${kind} [${sign}${value}]` : `visit.${kind} [${sign}]`;
  }
  if (type === "category_id") {
    const value = (item.querySelector("[data-f='categoryIdValue']")?.value || "").trim();
    return value ? `category id [${value}]` : "category id";
  }
  if (type === "category_segment") {
    const kind = (item.querySelector("[data-f='categorySegmentKind']")?.value || "any").trim();
    return `category segment.${kind}`;
  }
  if (type === "push_reactivation") return "push reactivation";
  return type;
}

function targetingLabelFromCard(card) {
  const items = getTargetingItems(card);
  if (!items.length) return "true";
  if (items.length === 1) return targetingLabelFromItem(items[0]);
  const mode = getTargetingMode(card);
  const labels = items.map(targetingLabelFromItem).filter(Boolean);
  const summary = labels.length ? labels.join(", ") : `${items.length}`;
  return `${mode} (${summary})`;
}

function targetingModeRowTemplate(id, mode, suffix = "0") {
  const safeId = String(id || "1");
  const isOr = mode === "or";
  return `
    <div class="row targetingModeRow">
      <label></label>
      <div class="segmented segmented--sm" role="radiogroup" aria-label="targeting node">
        <input id="tmode_${safeId}_${suffix}_and" type="radio" name="tmode_${safeId}_${suffix}" data-f="targetingMode" value="and" ${isOr ? "" : "checked"} />
        <label for="tmode_${safeId}_${suffix}_and">and</label>
        <input id="tmode_${safeId}_${suffix}_or" type="radio" name="tmode_${safeId}_${suffix}" data-f="targetingMode" value="or" ${isOr ? "checked" : ""} />
        <label for="tmode_${safeId}_${suffix}_or">or</label>
      </div>
    </div>
  `;
}

function buildTargetingOptionsHtml() {
  return [
    { value: "true", label: "true" },
    { value: "geo_country_positive", label: "geo (дефолт: Россия)" },
    { value: "segment_negative", label: "NOT segment (дефолт: НЕ «Никого нет»)" },
    { value: "operation", label: "operation" },
    { value: "visit", label: "visit" },
    { value: "product_id", label: "product id" },
    { value: "product_segment", label: "product segment" },
    { value: "category_id", label: "category id" },
    { value: "category_segment", label: "category segment" },
    { value: "push_reactivation", label: "push reactivation" },
  ]
    .map((opt) => `<option value="${opt.value}">${opt.label}</option>`)
    .join("");
}

function buildSubstringKindOptionsHtml() {
  return [
    { value: "substring", label: "substring", selected: true },
    { value: "notSubstring", label: "notSubstring" },
    { value: "startsWith", label: "startsWith" },
    { value: "endsWith", label: "endsWith" },
  ]
    .map((opt) => `<option value="${opt.value}"${opt.selected ? " selected" : ""}>${opt.label}</option>`)
    .join("");
}

function buildVisitKindOptionsHtml() {
  return [
    { value: "gte", label: "gte (≥)", selected: true },
    { value: "lte", label: "lte (≤)" },
  ]
    .map((opt) => `<option value="${opt.value}"${opt.selected ? " selected" : ""}>${opt.label}</option>`)
    .join("");
}

function buildCategorySegmentKindOptionsHtml() {
  return [
    { value: "any", label: "any", selected: true },
    { value: "none", label: "none" },
  ]
    .map((opt) => `<option value="${opt.value}"${opt.selected ? " selected" : ""}>${opt.label}</option>`)
    .join("");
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
  const items = getTargetingItems(card);
  const needsSdk9 = items.some((item) => {
    const type = item.querySelector("[data-f='targeting']")?.value || "true";
    return type === "visit" || type === "push_reactivation";
  });
  // visit and push_reactivation require SDK 9+
  if (needsSdk9) {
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

let copyIconSeq = 0;
function nextCopyIconId(prefix = "copy") {
  copyIconSeq += 1;
  return `${prefix}_${copyIconSeq}`;
}

function copyIconSvg(maskId) {
  return `
                <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                  <defs>
                    <mask id="${maskId}">
                      <rect width="24" height="24" fill="white"/>
                      <rect x="4" y="9" width="11" height="11" rx="2" fill="black"/>
                    </mask>
                  </defs>
                  <rect x="9" y="4" width="11" height="11" rx="2" fill="none" stroke="currentColor" stroke-width="2" mask="url(#${maskId})"/>
                  <rect x="4" y="9" width="11" height="11" rx="2" fill="none" stroke="currentColor" stroke-width="2"/>
                </svg>
  `;
}

function hintCardTemplate({ name, body }) {
  const nameEncoded = encodeURIComponent(name);
  const bodyEncoded = encodeURIComponent(body);
  const nameIconId = nextCopyIconId("copy_name");
  const bodyIconId = nextCopyIconId("copy_body");
  return `
          <div class="hintCard">
            <div class="hintTitle">🧪 Example trigger for this targeting</div>
            <div class="hintLine">
              <span class="hint commentHint">name:</span>
              <button type="button" class="hintCopyBtn" data-action="copy_hint" data-copy-text="${nameEncoded}" aria-label="Copy name">
                ${copyIconSvg(nameIconId)}
              </button>
            </div>
            <div class="hintCode commentHint">${name}</div>
            <div class="hintLine">
              <span class="hint commentHint">body:</span>
              <button type="button" class="hintCopyBtn" data-action="copy_hint" data-copy-text="${bodyEncoded}" aria-label="Copy body">
                ${copyIconSvg(bodyIconId)}
              </button>
            </div>
            <div class="hintCode commentHint">${body}</div>
          </div>
  `;
}

function targetingItemTemplate(id) {
  const safeId = String(id || "1");
  const viewProductBody = `{ "viewProduct": { "product": { "ids": { "website": "1" } } } }`;
  const viewProductSegmentBody = `{ "viewProduct": { "product": { "ids": { "website": "4530" } } } }`;
  const viewCategoryBody = `{ "viewProductCategory": { "productCategory": { "ids": { "website": "1" } } } }`;
  const viewCategorySegmentBody = `{ "viewProductCategory": { "productCategory": { "ids": { "Website": "84" } } } }`;
  const viewProductName = "app.viewProduct";
  const viewCategoryName = "app.viewCategory";
  return `
      <div class="targetingItem">
        <div class="row">
          <label class="targetingLabel">targeting</label>
          <div class="fieldGroup">
            <select data-f="targeting">
              ${buildTargetingOptionsHtml()}
            </select>
            <button type="button" class="iconBtn tiny danger removeTargetBtn" data-action="remove_targeting" title="Remove targeting" aria-label="Remove targeting">✕</button>
          </div>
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
            <input data-f="opSystemName" type="text" value="test${safeId}" />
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
              ${buildVisitKindOptionsHtml()}
            </select>
            <span class="hint commentHint">kind</span>
          </div>
          <div class="fieldGroup">
            <input data-f="visitValue" type="number" min="0" value="1" />
            <span class="hint commentHint">value</span>
          </div>
        </div>

        <div class="row onlyProductId">
          <label>product id</label>
          <div class="fieldGroup">
            <select data-f="productIdKind">
              ${buildSubstringKindOptionsHtml()}
            </select>
            <span class="hint commentHint">kind</span>
          </div>
          <div class="fieldGroup">
            <input data-f="productIdValue" type="number" min="0" value="1" />
            <span class="hint commentHint">value</span>
          </div>
        </div>
        <div class="row hintRow onlyProductIdHint">
          <label></label>
          ${hintCardTemplate({ name: viewProductName, body: viewProductBody })}
        </div>

        <div class="row onlyProductSegment">
          <label>product segment</label>
          <div class="fieldGroup">
            <input data-f="prodSegExt" type="text" value="bc73175c-6cdb-4d06-8389-bdcfcfd4dda4" />
            <span class="hint commentHint">ExternalId</span>
          </div>
          <div class="fieldGroup">
            <input data-f="prodSegInt" type="text" value="50" />
            <span class="hint commentHint">InternalId</span>
          </div>
        </div>
        <div class="row hintRow onlyProductSegmentHint">
          <label></label>
          ${hintCardTemplate({ name: viewProductName, body: viewProductSegmentBody })}
        </div>

        <div class="row onlyCategoryId">
          <label>category id</label>
          <div class="fieldGroup">
            <select data-f="categoryIdKind">
              ${buildSubstringKindOptionsHtml()}
            </select>
            <span class="hint commentHint">kind</span>
          </div>
          <div class="fieldGroup">
            <input data-f="categoryIdValue" type="number" min="0" value="1" />
            <span class="hint commentHint">value</span>
          </div>
        </div>
        <div class="row hintRow onlyCategoryIdHint">
          <label></label>
          ${hintCardTemplate({ name: viewCategoryName, body: viewCategoryBody })}
        </div>

        <div class="row onlyCategorySegment">
          <label>category segment</label>
          <div class="fieldGroup">
            <select data-f="categorySegmentKind">
              ${buildCategorySegmentKindOptionsHtml()}
            </select>
            <span class="hint commentHint">kind</span>
          </div>
          <div class="fieldGroup">
            <input data-f="categorySegmentExtId" type="text" value="84" />
            <span class="hint commentHint">ExternalId</span>
          </div>
          <div class="fieldGroup">
            <input data-f="categorySegmentExtSystem" type="text" value="Website" />
            <span class="hint commentHint">Name</span>
          </div>
        </div>
        <div class="row hintRow onlyCategorySegmentHint">
          <label></label>
          ${hintCardTemplate({ name: viewCategoryName, body: viewCategorySegmentBody })}
        </div>
      </div>
  `;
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

      <div class="targetingList">
        ${targetingItemTemplate(id)}
      </div>
      <div class="row targetingActions">
        <label></label>
        <div class="fieldGroup">
          <button type="button" data-action="add_targeting" class="ghost">Add targeting</button>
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

function updateTargetingModeUI(card) {
  if (!card) return;
  const mode = getTargetingMode(card);
  const andRadios = card.querySelectorAll("input[type='radio'][data-f='targetingMode'][value='and']");
  const orRadios = card.querySelectorAll("input[type='radio'][data-f='targetingMode'][value='or']");
  andRadios.forEach((x) => { x.checked = mode === "and"; });
  orRadios.forEach((x) => { x.checked = mode === "or"; });
}

function updateTargetingOptions(card) {
  if (!card) return;
  const items = getTargetingItems(card);
  const hasNonExclusive = items.some((item) => !isExclusiveTargeting(getTargetingTypeFromItem(item)));
  items.forEach((item) => {
    const sel = item.querySelector("[data-f='targeting']");
    if (!sel) return;
    const cur = sel.value;
    const keepExclusiveVisible = isExclusiveTargeting(cur);
    Array.from(sel.options).forEach((opt) => {
      if (!isExclusiveTargeting(opt.value)) return;
      const hide = hasNonExclusive && !keepExclusiveVisible;
      opt.disabled = hide;
      opt.hidden = hide;
    });
  });
}

function updateTargetingJoiners(card) {
  if (!card) return;
  const list = card.querySelector(".targetingList");
  if (!list) return;
  const mode = getTargetingMode(card);
  list.querySelectorAll(".targetingModeRow").forEach((n) => n.remove());
  const items = getTargetingItems(card);
  if (!items.length) return;
  const id = getInappId(card);
  if (items.length === 1) return;
  items.forEach((item, idx) => {
    if (idx === items.length - 1) return;
    item.insertAdjacentHTML("afterend", targetingModeRowTemplate(id, mode, String(idx)));
  });
}

function updateTargetingLabels(card) {
  if (!card) return;
  const items = getTargetingItems(card);
  const colors = [
    "#007FFF",
    "#2DBE8D",
    "#7C5CFF",
    "#38BDF8",
    "#22C55E",
    "#A78BFA",
    "#24B3A8",
    "#8B6EFF",
    "#4FD1C5",
    "#F472B6",
  ];
  items.forEach((item, idx) => {
    const label = item.querySelector(".targetingLabel");
    if (!label) return;
    const isMulti = items.length > 1;
    label.textContent = isMulti ? `targeting №${idx + 1}` : "targeting";
    if (isMulti) {
      item.classList.add("targetingMulti");
      item.style.setProperty("--targetingColor", colors[idx % colors.length]);
    } else {
      item.classList.remove("targetingMulti");
      item.style.removeProperty("--targetingColor");
    }
  });
}

function updateTargetingControls(card) {
  if (!card) return;
  if (!card.dataset.targetingMode) card.dataset.targetingMode = "and";
  const itemsAfter = getTargetingItems(card);
  const hasExclusive = itemsAfter.some((item) => isExclusiveTargeting(getTargetingTypeFromItem(item)));
  const isSingle = itemsAfter.length <= 1;
  itemsAfter.forEach((item) => {
    const btn = item.querySelector("button.removeTargetBtn");
    if (!btn) return;
    if (isSingle) {
      btn.dataset.action = "reset_targeting";
      btn.classList.remove("danger");
      btn.title = "Reset targeting to true";
      btn.setAttribute("aria-label", "Reset targeting to true");
      btn.textContent = "↺";
    } else {
      btn.dataset.action = "remove_targeting";
      btn.classList.add("danger");
      btn.title = "Remove targeting";
      btn.setAttribute("aria-label", "Remove targeting");
      btn.textContent = "✕";
    }
    btn.disabled = false;
    btn.setAttribute("aria-disabled", "false");
  });
  const addBtn = card.querySelector("button[data-action='add_targeting']");
  if (addBtn) {
    addBtn.disabled = hasExclusive;
    addBtn.setAttribute("aria-disabled", hasExclusive ? "true" : "false");
  }
  updateTargetingModeUI(card);
  updateTargetingJoiners(card);
  updateTargetingOptions(card);
  updateTargetingLabels(card);
}

function createTargetingItem(card, { afterItem = null } = {}) {
  const list = card?.querySelector?.(".targetingList");
  if (!list) return null;
  const id = getInappId(card);
  if (afterItem) afterItem.insertAdjacentHTML("afterend", targetingItemTemplate(id));
  else list.insertAdjacentHTML("beforeend", targetingItemTemplate(id));
  const items = getTargetingItems(card);
  return items[items.length - 1] || null;
}

function addTargetingItem(card) {
  if (!card) return;
  const item = createTargetingItem(card);
  if (!item) return;
  const sel = item.querySelector("[data-f='targeting']");
  if (sel) sel.value = "geo_country_positive";
  updateCardVisibility(card);
  applySdkAutofillForTargeting(card);
  updateTargetingControls(card);
  scheduleGenerate();
}

function removeTargetingItem(card, item) {
  if (!card || !item) return;
  const items = getTargetingItems(card);
  if (items.length <= 1) return;
  item.remove();
  updateCardVisibility(card);
  applySdkAutofillForTargeting(card);
  updateTargetingControls(card);
  scheduleGenerate();
}

function resetTargetingItem(card, item) {
  if (!card || !item) return;
  const defaultValues = {
    targeting: "true",
    geoIds: "2017370",
    segExt: "648f11ff-053f-4de1-a94b-5b50945e961a",
    segInt: "43",
    opSystemName: `test${getInappId(card)}`,
    opInternalId: "777",
    visitKind: "gte",
    visitValue: "1",
    productIdKind: "substring",
    productIdValue: "1",
    prodSegExt: "bc73175c-6cdb-4d06-8389-bdcfcfd4dda4",
    prodSegInt: "50",
    categoryIdKind: "substring",
    categoryIdValue: "1",
    categorySegmentKind: "any",
    categorySegmentExtId: "84",
    categorySegmentExtSystem: "Website",
  };
  const set = (root, sel, val) => {
    const node = root.querySelector(sel);
    if (!node) return;
    node.value = val;
  };
  applyTargetingValuesToItem(item, defaultValues, set);
  updateCardVisibility(card);
  applySdkAutofillForTargeting(card);
  updateTargetingControls(card);
  scheduleGenerate();
}

function getTargetingValuesFromItem(item, get) {
  return {
    targeting: get(item, "[data-f='targeting']"),
    geoIds: get(item, "[data-f='geoIds']"),
    segInt: get(item, "[data-f='segInt']"),
    segExt: get(item, "[data-f='segExt']"),
    productIdKind: get(item, "[data-f='productIdKind']"),
    productIdValue: get(item, "[data-f='productIdValue']"),
    prodSegInt: get(item, "[data-f='prodSegInt']"),
    prodSegExt: get(item, "[data-f='prodSegExt']"),
    opSystemName: get(item, "[data-f='opSystemName']"),
    opInternalId: get(item, "[data-f='opInternalId']"),
    visitKind: get(item, "[data-f='visitKind']"),
    visitValue: get(item, "[data-f='visitValue']"),
    categoryIdKind: get(item, "[data-f='categoryIdKind']"),
    categoryIdValue: get(item, "[data-f='categoryIdValue']"),
    categorySegmentKind: get(item, "[data-f='categorySegmentKind']"),
    categorySegmentExtId: get(item, "[data-f='categorySegmentExtId']"),
    categorySegmentExtSystem: get(item, "[data-f='categorySegmentExtSystem']"),
  };
}

function applyTargetingValuesToItem(item, t, set) {
  set(item, "[data-f='targeting']", t.targeting);
  set(item, "[data-f='geoIds']", t.geoIds);
  set(item, "[data-f='segInt']", t.segInt);
  set(item, "[data-f='segExt']", t.segExt);
  set(item, "[data-f='productIdKind']", t.productIdKind);
  set(item, "[data-f='productIdValue']", t.productIdValue);
  set(item, "[data-f='prodSegInt']", t.prodSegInt);
  set(item, "[data-f='prodSegExt']", t.prodSegExt);
  set(item, "[data-f='opSystemName']", t.opSystemName);
  set(item, "[data-f='opInternalId']", t.opInternalId);
  set(item, "[data-f='visitKind']", t.visitKind);
  set(item, "[data-f='visitValue']", t.visitValue);
  set(item, "[data-f='categoryIdKind']", t.categoryIdKind);
  set(item, "[data-f='categoryIdValue']", t.categoryIdValue);
  set(item, "[data-f='categorySegmentKind']", t.categorySegmentKind);
  set(item, "[data-f='categorySegmentExtId']", t.categorySegmentExtId);
  set(item, "[data-f='categorySegmentExtSystem']", t.categorySegmentExtSystem);
}

function cardValues(card) {
  const get = (root, sel) => root.querySelector(sel)?.value;
  const getAuto = (sel) => card.querySelector(sel)?.dataset?.auto === "true";
  const getChecked = (sel) => !!card.querySelector(sel)?.checked;
  const getRadio = (sel) => card.querySelector(sel)?.value;
  const items = getTargetingItems(card);
  const targetings = items.map((item) => getTargetingValuesFromItem(item, get));
  return {
    formType: getRadio("input[type='radio'][data-f='formType']:checked") || "modal",
    snackbarPos: getRadio("input[type='radio'][data-f='snackbarPos']:checked") || "top",
    snackbarMargins: getChecked("[data-f='snackbarMargins']"),
    frequency: getRadio("input[type='radio'][data-f='frequency']:checked") || "lifetime_once",
    periodicValue: get(card, "[data-f='periodicValue']"),
    targetingMode: getTargetingMode(card),
    targetings,
    isPriority: getRadio("input[type='radio'][data-f='isPriority']:checked") || "false",
    delayMode: getRadio("input[type='radio'][data-f='delayMode']:checked") || "null",
    delaySec: get(card, "[data-f='delaySec']"),
    imageUrl: get(card, "[data-f='imageUrl']"),
    imageUrlAuto: getAuto("[data-f='imageUrl']"),
    redirectUrl: get(card, "[data-f='redirectUrl']"),
    redirectUrlAuto: getAuto("[data-f='redirectUrl']"),
    payloadMode: get(card, "[data-f='payloadMode']"),
    payloadPreset: String(card?.dataset?.payloadPreset || ""),
    payload: card.querySelector("[data-f='payload']")?.value ?? "",
    payloadAuto: getAuto("[data-f='payload']"),
  };
}

function applyCardValues(card, v) {
  const set = (root, sel, val) => {
    const node = root.querySelector(sel);
    if (!node) return;
    if (val == null) return;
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
  set(card, "[data-f='periodicValue']", v.periodicValue);

  const list = card.querySelector(".targetingList");
  if (list) list.innerHTML = "";
  const targetings = Array.isArray(v.targetings) && v.targetings.length
    ? v.targetings
    : [{ targeting: "true" }];
  targetings.forEach((t) => {
    const item = createTargetingItem(card);
    if (!item) return;
    applyTargetingValuesToItem(item, t, set);
  });
  card.dataset.targetingMode = v.targetingMode === "or" ? "or" : "and";
  updateTargetingModeUI(card);

  const pr = String(v.isPriority || "false");
  const r = card.querySelectorAll("input[type='radio'][data-f='isPriority']");
  r.forEach((x) => { x.checked = x.value === pr; });

  const dm = String(v.delayMode || "null");
  const dr = card.querySelectorAll("input[type='radio'][data-f='delayMode']");
  dr.forEach((x) => { x.checked = x.value === dm; });
  set(card, "[data-f='delaySec']", v.delaySec);
  set(card, "[data-f='imageUrl']", v.imageUrl);
  setAuto("[data-f='imageUrl']", v.imageUrlAuto);
  set(card, "[data-f='redirectUrl']", v.redirectUrl);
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
  updateTargetingControls(card);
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
  newCard.dataset.targetingMode = newCard.dataset.targetingMode || "and";
  updateCardVisibility(newCard);
  updateTargetingControls(newCard);
  updateInappDeleteButtonsState();
  scheduleGenerate();
  return newCard;
}

function updateCardVisibility(card) {
  if (!card) return;
  const _scroller = document.querySelector(".panelLeft .panelScroll");
  const _savedScrollTop = _scroller ? _scroller.scrollTop : 0;

  const formTypeRaw = card.querySelector("input[type='radio'][data-f='formType']:checked")?.value || "modal";
  const frequencyType = card.querySelector("input[type='radio'][data-f='frequency']:checked")?.value;
  const items = getTargetingItems(card);
  const delayMode = card.querySelector("input[type='radio'][data-f='delayMode']:checked")?.value || "null";

  const id = getInappId(card);
  const redirectNode = card.querySelector("[data-f='redirectUrl']");
  if (redirectNode && redirectNode.dataset.auto === "true") {
    const next = pickRedirect(id);
    if (redirectNode.value !== next) redirectNode.value = next;
  }

  const payloadMode = card.querySelector("[data-f='payloadMode']")?.value || "string";
  card.classList.toggle("payloadIsJson", payloadMode === "json");

  const isPushReactivation = items.some((item) => item.querySelector("[data-f='targeting']")?.value === "push_reactivation");
  const effectiveFormType = formTypeRaw;

  card.classList.toggle("isSnackbar", effectiveFormType === "snackbar");
  card.classList.toggle("isPeriodic", frequencyType === "periodic_seconds");
  card.classList.toggle("delayNull", delayMode === "null");
  card.classList.toggle("isPushReactivation", isPushReactivation);

  items.forEach((item) => {
    const targetingType = item.querySelector("[data-f='targeting']")?.value;
    item.classList.toggle("tGeo", targetingType === "geo_country_positive");
    item.classList.toggle("tSegment", targetingType === "segment_negative");
    item.classList.toggle("tProductId", targetingType === "product_id");
    item.classList.toggle("tProductSegment", targetingType === "product_segment");
    item.classList.toggle("tOperation", targetingType === "operation");
    item.classList.toggle("tVisit", targetingType === "visit");
    item.classList.toggle("tCategoryId", targetingType === "category_id");
    item.classList.toggle("tCategorySegment", targetingType === "category_segment");
  });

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

  if (_scroller) _scroller.scrollTop = _savedScrollTop;
}
