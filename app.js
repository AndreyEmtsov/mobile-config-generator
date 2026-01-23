// In-app Config Builder (MVP)
// - статик, без бэка
// - генерит конфиг под твои правила

const IMG_BY_ID = {
  "1": "https://mobpush-images.mindbox.ru/Mpush-test/456/5c7559bc-4095-4a66-9c43-8b8e3ec1f934.png",
  "2": "https://mobpush-images.mindbox.ru/Mpush-test/456/452c443e-8fe9-4caa-b357-8e4f9365dcab.png",
  "3": "https://mobpush-images.mindbox.ru/Mpush-test/456/98f9509c-8c0d-4aec-8123-6c3c7ec3bac9.png",
  "4": "https://mobpush-images.mindbox.ru/Mpush-test/456/98f1ca2f-fde1-43bb-aa66-5533fdaae1a1.png",
  "5": "https://mobpush-images.mindbox.ru/Mpush-test/456/0636542a-987d-446a-b676-776f5816e70d.png",
};

const REDIRECT_POOL = [
  "https://habr.com/ru/feed/",
  "https://yandex.ru/",
  "https://ru.wikipedia.org/wiki/Главная_страница",
  "https://ru.wikipedia.org/wiki/Портал:Технологии",
];

const DEFAULT_SETTINGS = {
  operations: {
    viewProduct: { systemName: "app.viewProduct" },
    viewCategory: { systemName: "app.viewCategory" },
  },
  ttl: { inapps: "1.00:00:00" },
  slidingExpiration: {
    config: "00:30:00",
    pushTokenKeepalive: "14.00:00:00",
  },
  inapp: {
    maxInappsPerSession: 100,
    maxInappsPerDay: 100,
    minIntervalBetweenShows: "0.00:00:01",
  },
};

const el = (id) => document.getElementById(id);

function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

function secondsToMindboxDuration(sec) {
  // формат "d.HH:MM:SS" (у тебя встречается "0.00:00:01")
  const s = Math.max(0, Math.floor(sec));
  const days = Math.floor(s / 86400);
  const rem = s % 86400;
  const hh = Math.floor(rem / 3600);
  const mm = Math.floor((rem % 3600) / 60);
  const ss = rem % 60;
  const pad2 = (x) => String(x).padStart(2, "0");
  return `${days}.${pad2(hh)}:${pad2(mm)}:${pad2(ss)}`;
}

function secondsToHHMMSS(sec) {
  // формат "HH:MM:SS" (встречается в delayTime типа "0.00:00:05", но пусть будет единообразно)
  // Мы будем использовать "d.HH:MM:SS" везде для простоты.
  return secondsToMindboxDuration(sec);
}

function pickImage(id) {
  const idx = ((Number(id) - 1) % 5) + 1;
  return IMG_BY_ID[String(idx)];
}

function pickRedirect(id) {
  const idx = (Number(id) - 1) % REDIRECT_POOL.length;
  return REDIRECT_POOL[idx];
}

function buildBaseConfigFromUI() {
  const maxPerSession = Number(el("maxPerSession").value || 100);
  const maxPerDay = Number(el("maxPerDay").value || 100);
  const minIntervalSec = Number(el("minIntervalSec").value || 1);

  const slidingConfigSec = clamp(Number(el("slidingConfigSec").value || 1800), 1, 1800);

  const settings = structuredClone(DEFAULT_SETTINGS);
  settings.inapp.maxInappsPerSession = maxPerSession;
  settings.inapp.maxInappsPerDay = maxPerDay;
  settings.inapp.minIntervalBetweenShows = secondsToMindboxDuration(minIntervalSec);
  settings.slidingExpiration.config = secondsToMindboxDuration(slidingConfigSec); // 0.00:30:00 вместо 00:30:00 (норм для консистентности)

  return {
    monitoring: { logs: [] },
    settings,
    inapps: [],
  };
}

function targetingFromUI(card) {
  const type = card.querySelector("[data-f='targeting']").value;

  if (type === "true") {
    return { nodes: [{ $type: "true" }], $type: "and" };
  }

  if (type === "geo_country_positive") {
    const idsRaw = card.querySelector("[data-f='geoIds']").value || "2017370";
    const ids = idsRaw.split(",").map(x => Number(x.trim())).filter(x => Number.isFinite(x));
    return { nodes: [{ kind: "positive", ids, $type: "country" }], $type: "or" };
  }

  if (type === "segment_negative") {
    return {
      nodes: [{
        kind: "negative",
        segmentationInternalId: card.querySelector("[data-f='segInt']").value || "43",
        segmentationExternalId: card.querySelector("[data-f='segExt']").value || "648f11ff-053f-4de1-a94b-5b50945e961a",
        segmentExternalId: card.querySelector("[data-f='segExt']").value || "648f11ff-053f-4de1-a94b-5b50945e961a",
        $type: "segment",
      }],
      $type: "and",
    };
  }

  if (type === "operation_test5") {
    const sys = card.querySelector("[data-f='opSystemName']").value || "test5";
    const internalId = card.querySelector("[data-f='opInternalId']").value || "95";
    return { nodes: [{ internalId, systemName: sys, $type: "apiMethodCall" }], $type: "and" };
  }

  if (type === "visit") {
    const kind = card.querySelector("[data-f='visitKind']").value; // lte/gte
    const value = Number(card.querySelector("[data-f='visitValue']").value || 100);
    return { nodes: [{ $type: "visit", kind, value }], $type: "and" };
  }

  if (type === "push_reactivation") {
    return { nodes: [{ value: false, $type: "pushEnabled" }], $type: "and" };
  }

  // fallback
  return { nodes: [{ $type: "true" }], $type: "and" };
}

function frequencyFromUI(card) {
  const type = card.querySelector("[data-f='frequency']").value;

  if (type === "lifetime_once") return { kind: "lifetime", $type: "once" };
  if (type === "session_once") return { kind: "session", $type: "once" };
  if (type === "periodic_seconds") {
    const value = Number(card.querySelector("[data-f='periodicValue']").value || 100);
    return { $type: "periodic", unit: "seconds", value };
  }

  return { kind: "lifetime", $type: "once" };
}

function formFromUI(id, card) {
  const formType = card.querySelector("[data-f='formType']").value; // modal/snackbar
  const gravity = card.querySelector("[data-f='snackbarPos']").value; // top/bottom (для snackbar)
  const image = card.querySelector("[data-f='imageUrl']").value || pickImage(id);
  const redirectUrl = card.querySelector("[data-f='redirectUrl']").value || pickRedirect(id);

  const payloadMode = card.querySelector("[data-f='payloadMode']").value; // string/json
  const payloadInput = card.querySelector("[data-f='payload']").value || `${id} payload`;
  const intentPayload = payloadMode === "json"
    ? safeJsonString(payloadInput)
    : payloadInput;

  const closeColor = card.querySelector("[data-f='closeColor']").value || "#000000";
  const closeLine = Number(card.querySelector("[data-f='closeLine']").value || 5);

  const base = {
    content: {
      background: {
        layers: [{
          action: {
            intentPayload,
            value: redirectUrl,
            $type: "redirectUrl",
          },
          source: { value: image, $type: "url" },
          $type: "image",
        }],
      },
      elements: [{
        color: closeColor,
        lineWidth: closeLine,
        size: { kind: "dp", width: 30, height: 30 },
        position: { margin: { kind: "proportion", top: 0.2, right: 0.2, left: 0, bottom: 0 } },
        $type: "closeButton",
      }],
    },
    imageUrl: "",
    redirectUrl: "",
    intentPayload: "",
    $type: formType,
  };

  if (formType === "snackbar") {
    base.content.position = {
      margin: { kind: "dp", top: 0, right: 0, left: 0, bottom: 0 },
      gravity: { horizontal: "center", vertical: gravity },
    };
    // для snackbar удобнее кнопку в угол
    base.content.elements[0].position.margin = { kind: "proportion", top: 0.025, right: 0.025, left: 0, bottom: 0 };
  }

  return {
    variants: [base],
  };
}

function safeJsonString(raw) {
  // пользователь может вставить JSON — мы его нормализуем и вернём как pretty-строку.
  // если невалидный — оставим как есть (но подсветим ошибку отдельно).
  try {
    const obj = JSON.parse(raw);
    return JSON.stringify(obj, null, 2);
  } catch {
    return raw;
  }
}

function validateQuick(config) {
  const errs = [];
  if (!config.settings?.inapp) errs.push("Нет settings.inapp");
  if (!Array.isArray(config.inapps)) errs.push("inapps должен быть массивом");

  // ID 1..N
  config.inapps.forEach((x, i) => {
    const expected = String(i + 1);
    if (String(x.id) !== expected) errs.push(`inapps[${i}].id должен быть "${expected}"`);
    if (!x.form?.variants?.[0]?.content?.background?.layers?.[0]?.source?.value) errs.push(`inapps[${i}] нет картинки source.value`);
  });

  // monitoring.logs всегда []
  if (!Array.isArray(config.monitoring?.logs) || config.monitoring.logs.length !== 0) {
    errs.push("monitoring.logs должен быть пустым массивом []");
  }

  // slidingExpiration.config 1..1800 сек
  // (мы задаём через UI и преобразуем, так что тут не строго)

  return errs;
}

function inappCardTemplate(id) {
  return `
  <div class="inappCard" data-inapp-id="${id}">
    <div class="inappTitle">
      <strong>In-app #${id}</strong>
      <span class="badge">id="${id}"</span>
    </div>

    <div class="row">
      <label>form type</label>
      <select data-f="formType">
        <option value="modal">modal</option>
        <option value="snackbar">snackbar</option>
      </select>
    </div>

    <div class="row">
      <label>snackbar position</label>
      <select data-f="snackbarPos">
        <option value="top">top</option>
        <option value="bottom">bottom</option>
      </select>
    </div>

    <div class="row">
      <label>sdk min / max</label>
      <input data-f="sdkMin" type="number" min="1" value="8" />
      <input data-f="sdkMax" type="text" value="null" />
      <span class="hint">max: null или число</span>
    </div>

    <div class="row">
      <label>frequency</label>
      <select data-f="frequency">
        <option value="lifetime_once">lifetime once</option>
        <option value="session_once">session once</option>
        <option value="periodic_seconds">periodic (seconds)</option>
      </select>
    </div>

    <div class="row">
      <label>periodic value</label>
      <input data-f="periodicValue" type="number" min="1" value="100" />
      <span class="hint">сек</span>
    </div>

    <div class="row">
      <label>targeting</label>
      <select data-f="targeting">
        <option value="true">всем (true)</option>
        <option value="geo_country_positive">гео (country ids, positive)</option>
        <option value="segment_negative">НЕ сегмент (negative)</option>
        <option value="operation_test5">операция (apiMethodCall)</option>
        <option value="visit">визиты (visit lte/gte)</option>
        <option value="push_reactivation">реактивация пушей (pushEnabled=false)</option>
      </select>
    </div>

    <div class="row">
      <label>geo ids</label>
      <input data-f="geoIds" type="text" value="2017370" />
      <span class="hint">через запятую</span>
    </div>

    <div class="row">
      <label>segment ids</label>
      <input data-f="segInt" type="text" value="43" />
      <input data-f="segExt" type="text" value="648f11ff-053f-4de1-a94b-5b50945e961a" />
    </div>

    <div class="row">
      <label>operation</label>
      <input data-f="opSystemName" type="text" value="test${id}" />
      <input data-f="opInternalId" type="text" value="95" />
    </div>

    <div class="row">
      <label>visit</label>
      <select data-f="visitKind">
        <option value="lte">lte</option>
        <option value="gte">gte</option>
      </select>
      <input data-f="visitValue" type="number" min="0" value="100" />
    </div>

    <div class="row">
      <label>isPriority</label>
      <select data-f="isPriority">
        <option value="false">false</option>
        <option value="true">true</option>
      </select>
    </div>

    <div class="row">
      <label>delayTime</label>
      <select data-f="delayMode">
        <option value="null">null</option>
        <option value="sec">секунды</option>
      </select>
      <input data-f="delaySec" type="number" min="0" value="5" />
    </div>

    <div class="divider"></div>

    <div class="row">
      <label>imageUrl</label>
      <input data-f="imageUrl" type="text" value="${pickImage(id)}" />
    </div>

    <div class="row">
      <label>redirectUrl</label>
      <input data-f="redirectUrl" type="text" value="${pickRedirect(id)}" />
    </div>

    <div class="row">
      <label>intentPayload</label>
      <select data-f="payloadMode">
        <option value="string">string</option>
        <option value="json">json</option>
      </select>
    </div>

    <div class="row">
      <label>payload value</label>
      <textarea data-f="payload">${id} payload</textarea>
    </div>

    <div class="row">
      <label>closeButton style</label>
      <input data-f="closeColor" type="text" value="${id === "1" || id === "2" ? "#FFFFFF" : "#000000"}" />
      <input data-f="closeLine" type="number" min="1" value="${id === "1" || id === "2" ? 15 : 5}" />
      <span class="hint">color / lineWidth</span>
    </div>
  </div>
  `;
}

function buildInappList() {
  const root = el("inappsRoot");
  root.innerHTML = "";
  const n = clamp(Number(el("inappCount").value || 7), 1, 20);
  for (let i = 1; i <= n; i++) {
    root.insertAdjacentHTML("beforeend", inappCardTemplate(String(i)));
  }
}

function generateConfig() {
  const config = buildBaseConfigFromUI();
  const cards = Array.from(document.querySelectorAll(".inappCard"));

  config.inapps = cards.map((card, idx) => {
    const id = String(idx + 1);

    const sdkMin = Number(card.querySelector("[data-f='sdkMin']").value || 8);
    const sdkMaxRaw = (card.querySelector("[data-f='sdkMax']").value || "null").trim();
    const sdkMax = (sdkMaxRaw === "null" || sdkMaxRaw === "") ? null : Number(sdkMaxRaw);

    const isPriority = card.querySelector("[data-f='isPriority']").value === "true";

    const delayMode = card.querySelector("[data-f='delayMode']").value;
    const delaySec = Number(card.querySelector("[data-f='delaySec']").value || 0);
    const delayTime = delayMode === "null" ? null : secondsToMindboxDuration(delaySec);

    const targeting = targetingFromUI(card);
    const frequency = frequencyFromUI(card);

    // спец кейс: "инапп реактивации пушей" — у тебя это snackbar + pushPermission action
    const targetingType = card.querySelector("[data-f='targeting']").value;
    let form;
    if (targetingType === "push_reactivation") {
      // делаем как у тебя: snackbar, action = pushPermission, без redirectUrl value
      const image = card.querySelector("[data-f='imageUrl']").value || pickImage(id);
      const gravity = card.querySelector("[data-f='snackbarPos']").value;
      form = {
        variants: [{
          content: {
            background: {
              layers: [{
                action: { intentPayload: "", $type: "pushPermission" },
                source: { value: image, $type: "url" },
                $type: "image",
              }],
            },
            position: {
              margin: { kind: "dp", top: 0, right: 20, left: 20, bottom: 0 },
              gravity: { horizontal: "center", vertical: gravity === "top" ? "top" : "bottom" },
            },
            elements: [{
              color: "#FF0000",
              lineWidth: 15,
              size: { kind: "dp", width: 30, height: 30 },
              position: { margin: { kind: "proportion", top: 0.125, right: 0.125, left: 0, bottom: 0 } },
              $type: "closeButton",
            }],
          },
          imageUrl: "",
          redirectUrl: "",
          intentPayload: "",
          $type: "snackbar",
        }],
      };
    } else {
      form = formFromUI(id, card);
    }

    return {
      id,
      isPriority,
      delayTime,
      sdkVersion: { min: sdkMin, max: Number.isFinite(sdkMax) ? sdkMax : null },
      frequency,
      targeting,
      form,
    };
  });

  const errs = validateQuick(config);

  el("output").textContent = JSON.stringify(config, null, 2);
  el("errors").textContent = errs.length ? `Ошибки/предупреждения:\n- ${errs.join("\n- ")}` : "";

  return config;
}

function copyOutput() {
  const txt = el("output").textContent || "";
  navigator.clipboard.writeText(txt);
}

function downloadOutput() {
  const txt = el("output").textContent || "";
  const blob = new Blob([txt], { type: "application/json;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "inapp-config.json";
  a.click();
  URL.revokeObjectURL(a.href);
}

function resetAll() {
  el("maxPerSession").value = 100;
  el("maxPerDay").value = 100;
  el("minIntervalSec").value = 1;
  el("slidingConfigSec").value = 1800;
  el("inappCount").value = 7;
  buildInappList();
  generateConfig();
}

document.addEventListener("DOMContentLoaded", () => {
  el("buildListBtn").addEventListener("click", () => { buildInappList(); });
  el("generateBtn").addEventListener("click", () => { generateConfig(); });
  el("copyBtn").addEventListener("click", () => { copyOutput(); });
  el("downloadBtn").addEventListener("click", () => { downloadOutput(); });
  el("resetBtn").addEventListener("click", () => { resetAll(); });

  buildInappList();
  generateConfig();
});
