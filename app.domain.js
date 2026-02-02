// Domain layer: config build/generation, UI<->JSON sync, validation

function buildBaseConfigFromUI() {
  const maxPerSession = Number(el("maxPerSession").value || 100);
  const maxPerDay = Number(el("maxPerDay").value || 100);
  const minIntervalSec = Number(el("minIntervalSec").value || 1);
  const slidingConfigSec = Number(el("slidingConfigSec").value || 1800);

  const settings = structuredClone(DEFAULT_SETTINGS);
  settings.inapp.maxInappsPerSession = maxPerSession;
  settings.inapp.maxInappsPerDay = maxPerDay;
  settings.inapp.minIntervalBetweenShows = secondsToTimespan(minIntervalSec);
  settings.slidingExpiration.config = secondsToTimespan(slidingConfigSec);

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
    return { nodes: [{ kind: "positive", ids, $type: "country" }], $type: "and" };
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

  if (type === "operation") {
    const sys = card.querySelector("[data-f='opSystemName']").value || "test5";
    const internalId = card.querySelector("[data-f='opInternalId']").value || "777";
    return { nodes: [{ internalId, systemName: sys, $type: "apiMethodCall" }], $type: "and" };
  }

  if (type === "visit") {
    const kind = card.querySelector("[data-f='visitKind']").value;
    const value = Number(card.querySelector("[data-f='visitValue']").value || 100);
    return { nodes: [{ $type: "visit", kind, value }], $type: "and" };
  }

  if (type === "push_reactivation") {
    return { nodes: [{ value: false, $type: "pushEnabled" }], $type: "and" };
  }

  return { nodes: [{ $type: "true" }], $type: "and" };
}

function frequencyFromUI(card) {
  const type = card.querySelector("input[type='radio'][data-f='frequency']:checked")?.value || "lifetime_once";

  if (type === "lifetime_once") return { kind: "lifetime", $type: "once" };
  if (type === "session_once") return { kind: "session", $type: "once" };
  if (type === "periodic_seconds") {
    const value = Number(card.querySelector("[data-f='periodicValue']").value || 100);
    return { $type: "periodic", unit: "seconds", value };
  }

  return { kind: "lifetime", $type: "once" };
}

// User enters unescaped JSON; it becomes a string in the final config via JSON.stringify
function safeJsonString(raw) {
  try {
    const obj = JSON.parse(raw);
    return JSON.stringify(obj);
  } catch {
    return raw;
  }
}

function formFromUI(id, card) {
  const formType = card.querySelector("input[type='radio'][data-f='formType']:checked")?.value || "modal";
  const gravity = card.querySelector("input[type='radio'][data-f='snackbarPos']:checked")?.value || "top";
  const snackbarMarginsOn = !!card.querySelector("[data-f='snackbarMargins']")?.checked;
  const image = card.querySelector("[data-f='imageUrl']").value || pickImage(id, {
    targetingLabel: targetingLabelFromCard(card),
    formLabel: formLabelFromCard(card),
  });
  const redirectNode = card.querySelector("[data-f='redirectUrl']");
  const redirectAuto = redirectNode?.dataset?.auto === "true";
  const redirectUrl = (redirectNode && !redirectAuto)
    ? (redirectNode.value || pickRedirect(id))
    : pickRedirect(id);

  const payloadMode = card.querySelector("[data-f='payloadMode']").value;
  const payloadNode = card.querySelector("[data-f='payload']");
  const payloadInput = payloadNode?.value || "";
  const intentPayload = payloadMode === "json"
    ? safeJsonString(payloadInput || defaultPayloadJson())
    : (payloadInput || randomPromoCode(id));

  const closeDefaults = (formType === "snackbar")
    ? { color: "#000000", lineWidth: 5, size: 30, top: 0.025, right: 0.025 }
    : { color: "#000000", lineWidth: 5, size: 30, top: 0.2, right: 0.2 };
  const close = getCloseButtonFromCard(card, closeDefaults);
  const closeHidden = formType === "snackbar" && (card?.dataset?.closeHidden === "true");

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
      elements: closeHidden ? [] : [{
        color: close.color,
        lineWidth: close.lineWidth,
        size: { kind: "dp", width: close.size, height: close.size },
        position: { margin: { kind: "proportion", top: close.top, right: close.right, left: 0, bottom: 0 } },
        $type: "closeButton",
      }],
    },
    imageUrl: "",
    redirectUrl: "",
    intentPayload: "",
    $type: formType,
  };

  if (formType === "snackbar") {
    const lr = snackbarMarginsOn ? 20 : 0;
    base.content.position = {
      margin: { kind: "dp", top: 0, right: lr, left: lr, bottom: 0 },
      gravity: { horizontal: "center", vertical: gravity },
    };
  }

  return {
    variants: [base],
  };
}

function validateQuick(config) {
  const errs = [];
  if (!config.settings?.inapp) errs.push("Missing settings.inapp");
  if (!Array.isArray(config.inapps)) errs.push("inapps must be an array");

  const seenIds = new Set();
  config.inapps.forEach((x, i) => {
    const id = String(x.id ?? "");
    if (!id) errs.push(`inapps[${i}].id is required`);
    if (id && seenIds.has(id)) errs.push(`inapps[${i}].id is duplicated: "${id}"`);
    seenIds.add(id);
    if (!x.form?.variants?.[0]?.content?.background?.layers?.[0]?.source?.value) errs.push(`inapps[${i}] missing image source.value`);
    if (x.sdkVersion?.min == null) errs.push(`inapps[${i}] sdkVersion.min is required`);
    if (x.sdkVersion?.max !== null && !Number.isFinite(Number(x.sdkVersion?.max))) errs.push(`inapps[${i}] sdkVersion.max must be null or a number`);

    const layerAction = x.form?.variants?.[0]?.content?.background?.layers?.[0]?.action;
    if (layerAction?.$type === "redirectUrl") {
      if (typeof layerAction.intentPayload !== "string") errs.push(`inapps[${i}] intentPayload must be a string`);
      if (typeof layerAction.value !== "string" || !layerAction.value.trim()) errs.push(`inapps[${i}] redirectUrl is required`);
    }
  });

  if (!Array.isArray(config.monitoring?.logs) || config.monitoring.logs.length !== 0) {
    errs.push("monitoring.logs must be an empty array []");
  }

  return errs;
}

function generateConfig() {
  const config = buildBaseConfigFromUI();
  const cards = getInappCards();

  config.inapps = cards.map((card) => {
    const id = getInappId(card);
    const sdkVersion = getSdkVersionFromCard(card);

    const isPriority = (card.querySelector("input[type='radio'][data-f='isPriority']:checked")?.value || "false") === "true";

    const delayMode = card.querySelector("input[type='radio'][data-f='delayMode']:checked")?.value || "null";
    const delaySec = Number(card.querySelector("[data-f='delaySec']").value || 0);
    const delayTime = delayMode === "null" ? null : secondsToTimespan(delaySec);

    const targeting = targetingFromUI(card);
    const frequency = frequencyFromUI(card);

    // Push reactivation: snackbar with pushPermission action (no redirectUrl)
    const targetingType = card.querySelector("[data-f='targeting']").value;
    let form;
    if (targetingType === "push_reactivation") {
      const image = card.querySelector("[data-f='imageUrl']").value || pickImage(id, {
        targetingLabel: targetingLabelFromCard(card),
        formLabel: formLabelFromCard(card),
      });
      const gravity = card.querySelector("input[type='radio'][data-f='snackbarPos']:checked")?.value || "top";
      const formType = card.querySelector("input[type='radio'][data-f='formType']:checked")?.value || "snackbar";
      const snackbarMarginsOn = !!card.querySelector("[data-f='snackbarMargins']")?.checked;
      const close = getCloseButtonFromCard(card, { color: "#FF0000", lineWidth: 15, size: 30, top: 0.125, right: 0.125 });
      const closeHidden = formType === "snackbar" && (card?.dataset?.closeHidden === "true");
      const lr = snackbarMarginsOn ? 20 : 0;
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
            ...(formType === "snackbar"
              ? {
                position: {
                  margin: { kind: "dp", top: 0, right: lr, left: lr, bottom: 0 },
                  gravity: { horizontal: "center", vertical: gravity === "top" ? "top" : "bottom" },
                },
              }
              : {}),
            elements: [{
              ...(closeHidden
                ? {}
                : {
                  color: close.color,
                  lineWidth: close.lineWidth,
                  size: { kind: "dp", width: close.size, height: close.size },
                  position: { margin: { kind: "proportion", top: close.top, right: close.right, left: 0, bottom: 0 } },
                  $type: "closeButton",
                }),
            }].filter((x) => Object.keys(x).length > 0),
          },
          imageUrl: "",
          redirectUrl: "",
          intentPayload: "",
          $type: formType,
        }],
      };
    } else {
      form = formFromUI(id, card);
    }

    return {
      id,
      isPriority,
      delayTime,
      sdkVersion,
      frequency,
      targeting,
      form,
    };
  });

  const errs = validateQuick(config);
  const text = JSON.stringify(config, null, 2);

  if (!outputDirty) {
    lastGeneratedText = text;
    suppressOutputInput = true;
    setOutputText(text, { preserveView: true });
    primeEditorHistoryToCurrent();
    requestAnimationFrame(() => {
      suppressOutputInput = false;
      setOutputDirty(false);
    });
    scheduleJsonNavUpdate();
    updateScrollShadows();
  }

  if (outputDirty) {
    try {
      JSON.parse(getOutputText() || "");
      setEditorStatus("", { error: false });
      showEditorError("");
    } catch (e) {
      setEditorStatus("", { error: false });
      showEditorError(`Invalid JSON: ${String(e?.message || e)}`);
    }
  } else {
    setEditorStatus("", { error: false });
    showEditorError(errs.length ? `Warnings:\n- ${errs.join("\n- ")}` : "");
  }

  return config;
}

let generateTimer = null;
function scheduleGenerate() {
  if (generateTimer) window.clearTimeout(generateTimer);
  generateTimer = window.setTimeout(() => {
    generateTimer = null;
    generateConfig();
    // Highlight payload JSON errors
    getInappCards().forEach((card) => {
      const payloadMode = card.querySelector("[data-f='payloadMode']")?.value;
      const payloadNode = card.querySelector("[data-f='payload']");
      if (!payloadNode) return;
      if (payloadMode !== "json") {
        payloadNode.classList.remove("fieldError");
        return;
      }
      const raw = payloadNode.value || "";
      try {
        JSON.parse(raw);
        payloadNode.classList.remove("fieldError");
      } catch {
        payloadNode.classList.add("fieldError");
      }
    });
  }, 150);
}

function inferTargetingTypeFromConfig(targeting) {
  const nodes = Array.isArray(targeting?.nodes) ? targeting.nodes : [];
  const first = nodes[0] || null;
  if (first?.$type === "pushEnabled" && first.value === false) return "push_reactivation";
  if (first?.$type === "true") return "true";
  if (first?.$type === "country") return "geo_country_positive";
  if (first?.$type === "segment") return "segment_negative";
  if (first?.$type === "apiMethodCall") return "operation";
  if (first?.$type === "visit") return "visit";
  return "true";
}

function inferFrequencyTypeFromConfig(freq) {
  if (freq?.$type === "periodic") return "periodic_seconds";
  if (freq?.$type === "once" && freq?.kind === "session") return "session_once";
  return "lifetime_once";
}

function inferPayloadModeFromIntentPayload(intentPayload) {
  const raw = String(intentPayload ?? "");
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") return "json";
    return "string";
  } catch {
    return "string";
  }
}

function applyConfigToUI(config) {
  const maxPerSession = Number(config?.settings?.inapp?.maxInappsPerSession ?? 100);
  const maxPerDay = Number(config?.settings?.inapp?.maxInappsPerDay ?? 100);
  const minIntervalRaw = config?.settings?.inapp?.minIntervalBetweenShows;
  const minIntervalSec = parseTimespanToSeconds(minIntervalRaw) ?? 1;
  const slidingRaw = config?.settings?.slidingExpiration?.config;
  const slidingSec = parseTimespanToSeconds(slidingRaw) ?? 1800;

  el("maxPerSession").value = String(Number.isFinite(maxPerSession) ? maxPerSession : 100);
  el("maxPerDay").value = String(Number.isFinite(maxPerDay) ? maxPerDay : 100);
  el("minIntervalSec").value = String(clamp(minIntervalSec, 0, 86400));
  el("slidingConfigSec").value = String(Number.isFinite(slidingSec) ? slidingSec : 1800);

  const root = el("inappsRoot");
  root.innerHTML = "";
  const inapps = Array.isArray(config?.inapps) ? config.inapps : [];
  const list = inapps.length ? inapps : [{ id: "1" }];

  for (const inapp of list) {
    const id = String(inapp?.id ?? "1");
    const card = createInappCardWithId(id);
    if (!card) continue;

    const targetingType = inferTargetingTypeFromConfig(inapp?.targeting);
    const freqType = inferFrequencyTypeFromConfig(inapp?.frequency);
    const variant = inapp?.form?.variants?.[0] || {};
    const layer = variant?.content?.background?.layers?.[0] || {};
    const action = layer?.action || {};
    const imgUrl = String(layer?.source?.value || "");

    const snackbarPos = variant?.content?.position?.gravity?.vertical === "bottom" ? "bottom" : "top";
    const formType = variant?.$type === "snackbar" ? "snackbar" : "modal";
    const formLabelFromParsed = formType === "snackbar" ? `snackbar.${snackbarPos}` : "modal";

    const pm = variant?.content?.position?.margin;
    const snackbarMargins = formType === "snackbar"
      && pm?.kind === "dp"
      && Number(pm?.left ?? 0) === 20
      && Number(pm?.right ?? 0) === 20
      && Number(pm?.top ?? 0) === 0
      && Number(pm?.bottom ?? 0) === 0;

    const elementsArr = Array.isArray(variant?.content?.elements) ? variant.content.elements : [];
    const close = elementsArr[0] || null;

    card.dataset.sdkMin = String(Number(inapp?.sdkVersion?.min ?? 8));
    card.dataset.sdkMax = (inapp?.sdkVersion?.max == null) ? "null" : String(inapp.sdkVersion.max);
    const delayTime = inapp?.delayTime;
    const delaySec = parseTimespanToSeconds(delayTime) ?? 5;
    const delayMode = delayTime == null ? "null" : "sec";

    const payloadMode = targetingType === "push_reactivation"
      ? "string"
      : inferPayloadModeFromIntentPayload(action?.intentPayload);
    const payloadText = (() => {
      const raw = String(action?.intentPayload ?? "");
      if (payloadMode !== "json") return raw;
      try {
        const parsed = JSON.parse(raw);
        return JSON.stringify(parsed, null, 2);
      } catch {
        return raw;
      }
    })();

    const geoIds = Array.isArray(inapp?.targeting?.nodes?.[0]?.ids)
      ? inapp.targeting.nodes[0].ids.join(",")
      : "2017370";
    const segInt = String(inapp?.targeting?.nodes?.[0]?.segmentationInternalId ?? "43");
    const segExt = String(inapp?.targeting?.nodes?.[0]?.segmentationExternalId ?? "648f11ff-053f-4de1-a94b-5b50945e961a");
    const opSystemName = String(inapp?.targeting?.nodes?.[0]?.systemName ?? `test${id}`);
    const opInternalId = String(inapp?.targeting?.nodes?.[0]?.internalId ?? "777");
    const visitKind = String(inapp?.targeting?.nodes?.[0]?.kind ?? "lte");
    const visitValue = Number(inapp?.targeting?.nodes?.[0]?.value ?? 100);

    const periodicValue = Number(inapp?.frequency?.value ?? 100);

    const targetingLabelFromParsed = (() => {
      if (targetingType === "true") return "true";
      if (targetingType === "geo_country_positive") return geoIds ? `geo [${geoIds}]` : "geo";
      if (targetingType === "segment_negative") return "NOT segment";
      if (targetingType === "operation") return opSystemName ? `operation [${opSystemName}]` : "operation";
      if (targetingType === "visit") {
        const sign = visitKind === "gte" ? "≥" : "≤";
        return `visit.${visitKind} [${sign}${visitValue}]`;
      }
      if (targetingType === "push_reactivation") return "push reactivation";
      return targetingType;
    })();
    const defaultImg = pickImage(id, { targetingLabel: targetingLabelFromParsed, formLabel: formLabelFromParsed });

    card.dataset.closeHidden = elementsArr.length === 0 ? "true" : "false";
    if (close?.color) card.dataset.closeColor = String(close.color);
    if (close?.lineWidth != null) card.dataset.closeLineWidth = String(close.lineWidth);
    const closeSize = close?.size?.width ?? close?.size?.height;
    if (closeSize != null) card.dataset.closeSize = String(closeSize);
    const cm = close?.position?.margin;
    if (cm?.top != null) card.dataset.closeTop = String(cm.top);
    if (cm?.right != null) card.dataset.closeRight = String(cm.right);

    applyCardValues(card, {
      formType,
      snackbarPos,
      snackbarMargins,
      frequency: freqType,
      periodicValue: String(Number.isFinite(periodicValue) ? periodicValue : 100),
      targeting: targetingType,
      geoIds,
      segInt,
      segExt,
      opSystemName,
      opInternalId,
      visitKind,
      visitValue: String(Number.isFinite(visitValue) ? visitValue : 100),
      isPriority: inapp?.isPriority ? "true" : "false",
      delayMode,
      delaySec: String(clamp(delaySec, 0, 86400)),
      imageUrl: imgUrl || defaultImg,
      imageUrlAuto: !imgUrl || imgUrl === defaultImg,
      payloadMode,
      payload: payloadText,
      payloadAuto: false,
    });

    const redirectNode = card.querySelector("[data-f='redirectUrl']");
    if (redirectNode) {
      const vAction = variant?.content?.background?.layers?.[0]?.action;
      const v = String(vAction?.value || "");
      const auto = v === pickRedirect(id) || !v;
      redirectNode.value = v || pickRedirect(id);
      redirectNode.dataset.auto = auto ? "true" : "false";
    }
    updateCardVisibility(card);
  }
  updateInappDeleteButtonsState();
}

function applyJsonToUI() {
  const raw = getOutputText() || "";
  let parsed;
  try {
    parsed = JSON.parse(raw);
    highlightJsonError(null, raw);
  } catch (e) {
    setEditorStatus(`Invalid JSON: ${String(e?.message || e)}`, { error: true });
    highlightJsonError(e, raw);
    showEditorError("");
    flashButton(el("applyJsonBtn"), { error: true });
    return;
  }
  applyConfigToUI(parsed);
  setOutputDirty(false);
  scheduleGenerate();
  flashButton(el("applyJsonBtn"));
}

function discardJsonEdits() {
  suppressOutputInput = true;
  setOutputText(lastGeneratedText || "", { preserveView: true });
  suppressOutputInput = false;
  setOutputDirty(false);
  scheduleGenerate();
  flashButton(el("discardJsonBtn"));
}

function formatJson() {
  const raw = getOutputText() || "";
  try {
    const parsed = JSON.parse(raw);
    const formatted = JSON.stringify(parsed, null, 2);

    suppressOutputInput = true;
    setOutputText(formatted, { preserveView: false });
    suppressOutputInput = false;

    setOutputDirty(true);

    highlightJsonError(null, formatted);
    showEditorError("");
    flashButton(el("formatJsonBtn"));
  } catch (e) {
    highlightJsonError(e, raw);
    showEditorError(`Invalid JSON: ${String(e?.message || e)}`);
    flashButton(el("formatJsonBtn"), { error: true });
  }
}
