// Domain layer: config build/generation, UI<->JSON sync, validation

function buildBaseConfigFromUI() {
  const maxPerSession = Number(el("maxPerSession").value || 100);
  const maxPerDay = Number(el("maxPerDay").value || 100);
  const minIntervalSec = Number(el("minIntervalSec").value || 1);
  const slidingConfigSec = Number(el("slidingConfigSec").value || 1800);
  const sendInappShowError = (document.querySelector("input[type='radio'][data-f='sendInappShowError']:checked")?.value || "true") === "true";

  const settings = structuredClone(DEFAULT_SETTINGS);
  settings.inapp.maxInappsPerSession = maxPerSession;
  settings.inapp.maxInappsPerDay = maxPerDay;
  settings.inapp.minIntervalBetweenShows = secondsToTimespan(minIntervalSec);
  settings.slidingExpiration.config = secondsToTimespan(slidingConfigSec);
  settings.featureToggles = settings.featureToggles || {};
  settings.featureToggles.MobileSdkShouldSendInAppShowError = sendInappShowError;

  return {
    monitoring: { logs: [] },
    settings,
    inapps: [],
  };
}

function targetingNodeFromItem(item) {
  const type = item.querySelector("[data-f='targeting']").value;

  if (type === "true") return { $type: "true" };

  if (type === "geo_country_positive") {
    const idsRaw = item.querySelector("[data-f='geoIds']").value || "2017370";
    const ids = idsRaw.split(",").map(x => Number(x.trim())).filter(x => Number.isFinite(x));
    return { kind: "positive", ids, $type: "country" };
  }

  if (type === "segment_negative") {
    return {
      kind: "negative",
      segmentationInternalId: item.querySelector("[data-f='segInt']").value || "43",
      segmentationExternalId: item.querySelector("[data-f='segExt']").value || "648f11ff-053f-4de1-a94b-5b50945e961a",
      segmentExternalId: item.querySelector("[data-f='segExt']").value || "648f11ff-053f-4de1-a94b-5b50945e961a",
      $type: "segment",
    };
  }

  if (type === "product_id") {
    const kind = item.querySelector("[data-f='productIdKind']").value || "substring";
    const value = String(item.querySelector("[data-f='productIdValue']").value || "1");
    return { kind, value, $type: "viewProductId" };
  }

  if (type === "product_segment") {
    return {
      kind: "positive",
      segmentationInternalId: item.querySelector("[data-f='prodSegInt']").value || "50",
      segmentationExternalId: item.querySelector("[data-f='prodSegExt']").value || "bc73175c-6cdb-4d06-8389-bdcfcfd4dda4",
      segmentExternalId: item.querySelector("[data-f='prodSegExt']").value || "bc73175c-6cdb-4d06-8389-bdcfcfd4dda4",
      $type: "viewProductSegment",
    };
  }

  if (type === "operation") {
    const sys = item.querySelector("[data-f='opSystemName']").value || "test5";
    const internalId = item.querySelector("[data-f='opInternalId']").value || "777";
    return { internalId, systemName: sys, $type: "apiMethodCall" };
  }

  if (type === "visit") {
    const kind = item.querySelector("[data-f='visitKind']").value;
    const value = Number(item.querySelector("[data-f='visitValue']").value || 100);
    return { $type: "visit", kind, value };
  }

  if (type === "category_id") {
    const kind = item.querySelector("[data-f='categoryIdKind']").value || "substring";
    const value = String(item.querySelector("[data-f='categoryIdValue']").value || "1");
    return { kind, value, $type: "viewProductCategoryId" };
  }

  if (type === "category_segment") {
    const kind = item.querySelector("[data-f='categorySegmentKind']").value || "any";
    const externalId = item.querySelector("[data-f='categorySegmentExtId']").value || "84";
    const externalSystemName = item.querySelector("[data-f='categorySegmentExtSystem']").value || "Website";
    return {
      kind,
      values: [{
        id: "19",
        externalId,
        externalSystemName,
      }],
      $type: "viewProductCategoryIdIn",
    };
  }

  if (type === "push_reactivation") {
    return { value: false, $type: "pushEnabled" };
  }

  return { $type: "true" };
}

function targetingFromUI(card) {
  const items = getTargetingItems(card);
  const mode = getTargetingMode(card);
  const nodes = items.map(targetingNodeFromItem).filter(Boolean);
  if (!nodes.length) return { nodes: [{ $type: "true" }], $type: "and" };
  return { nodes, $type: mode };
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
    const hasPushReactivation = getTargetingItems(card).some(
      (item) => item.querySelector("[data-f='targeting']")?.value === "push_reactivation",
    );
    let form;
    if (hasPushReactivation) {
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

function inferTargetingTypeFromNode(node) {
  if (node?.$type === "pushEnabled" && node.value === false) return "push_reactivation";
  if (node?.$type === "true") return "true";
  if (node?.$type === "country") return "geo_country_positive";
  if (node?.$type === "segment") return "segment_negative";
  if (node?.$type === "viewProductId") return "product_id";
  if (node?.$type === "viewProductSegment") return "product_segment";
  if (node?.$type === "apiMethodCall") return "operation";
  if (node?.$type === "visit") return "visit";
  if (node?.$type === "viewProductCategoryId") return "category_id";
  if (node?.$type === "viewProductCategoryIdIn") return "category_segment";
  return "true";
}

function targetingUiFromNode(node, id) {
  const type = inferTargetingTypeFromNode(node);
  if (type === "geo_country_positive") {
    const geoIds = Array.isArray(node?.ids) ? node.ids.join(",") : "2017370";
    return { targeting: type, geoIds };
  }
  if (type === "segment_negative") {
    return {
      targeting: type,
      segInt: String(node?.segmentationInternalId ?? "43"),
      segExt: String(node?.segmentationExternalId ?? "648f11ff-053f-4de1-a94b-5b50945e961a"),
    };
  }
  if (type === "product_id") {
    return {
      targeting: type,
      productIdKind: String(node?.kind ?? "substring"),
      productIdValue: String(node?.value ?? "1"),
    };
  }
  if (type === "product_segment") {
    return {
      targeting: type,
      prodSegInt: String(node?.segmentationInternalId ?? "50"),
      prodSegExt: String(node?.segmentationExternalId ?? "bc73175c-6cdb-4d06-8389-bdcfcfd4dda4"),
    };
  }
  if (type === "operation") {
    return {
      targeting: type,
      opSystemName: String(node?.systemName ?? `test${id}`),
      opInternalId: String(node?.internalId ?? "777"),
    };
  }
  if (type === "visit") {
    return {
      targeting: type,
      visitKind: String(node?.kind ?? "lte"),
      visitValue: String(Number(node?.value ?? 100)),
    };
  }
  if (type === "category_id") {
    return {
      targeting: type,
      categoryIdKind: String(node?.kind ?? "substring"),
      categoryIdValue: String(node?.value ?? "1"),
    };
  }
  if (type === "category_segment") {
    const first = Array.isArray(node?.values) ? node.values[0] || {} : {};
    return {
      targeting: type,
      categorySegmentKind: String(node?.kind ?? "any"),
      categorySegmentExtId: String(first?.externalId ?? "84"),
      categorySegmentExtSystem: String(first?.externalSystemName ?? "Website"),
    };
  }
  return { targeting: type };
}

function targetingLabelFromUi(targetings, targetingMode) {
  if (targetings.length > 1) return `${targetingMode} (${targetings.length})`;
  const t = targetings[0] || {};
  const type = t.targeting || "true";
  if (type === "true") return "true";
  if (type === "geo_country_positive") return t.geoIds ? `geo [${t.geoIds}]` : "geo";
  if (type === "segment_negative") return "NOT segment";
  if (type === "product_id") return t.productIdValue ? `product id [${t.productIdValue}]` : "product id";
  if (type === "product_segment") return "product segment";
  if (type === "operation") return t.opSystemName ? `operation [${t.opSystemName}]` : "operation";
  if (type === "visit") {
    const sign = t.visitKind === "gte" ? "≥" : "≤";
    return `visit.${t.visitKind} [${sign}${t.visitValue}]`;
  }
  if (type === "category_id") return t.categoryIdValue ? `category id [${t.categoryIdValue}]` : "category id";
  if (type === "category_segment") return `category segment.${t.categorySegmentKind || "any"}`;
  if (type === "push_reactivation") return "push reactivation";
  return type;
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
  const sendInappShowError = config?.settings?.featureToggles?.MobileSdkShouldSendInAppShowError;

  el("maxPerSession").value = String(Number.isFinite(maxPerSession) ? maxPerSession : 100);
  el("maxPerDay").value = String(Number.isFinite(maxPerDay) ? maxPerDay : 100);
  el("minIntervalSec").value = String(clamp(minIntervalSec, 0, 86400));
  el("slidingConfigSec").value = String(Number.isFinite(slidingSec) ? slidingSec : 1800);
  const sendVal = sendInappShowError === false ? "false" : "true";
  const sendRadios = document.querySelectorAll("input[type='radio'][data-f='sendInappShowError']");
  sendRadios.forEach((x) => { x.checked = x.value === sendVal; });

  const root = el("inappsRoot");
  root.innerHTML = "";
  const inapps = Array.isArray(config?.inapps) ? config.inapps : [];
  const list = inapps.length ? inapps : [{ id: "1" }];

  for (const inapp of list) {
    const id = String(inapp?.id ?? "1");
    const card = createInappCardWithId(id);
    if (!card) continue;

    const targetingNodes = Array.isArray(inapp?.targeting?.nodes) ? inapp.targeting.nodes : [];
    const targetingMode = inapp?.targeting?.$type === "or" ? "or" : "and";
    const hasPushReactivation = targetingNodes.some((n) => n?.$type === "pushEnabled" && n.value === false);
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

    const payloadMode = hasPushReactivation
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

    const targetings = (targetingNodes.length ? targetingNodes : [{ $type: "true" }])
      .map((node) => targetingUiFromNode(node, id));

    const periodicValue = Number(inapp?.frequency?.value ?? 100);

    const targetingLabelFromParsed = targetingLabelFromUi(targetings, targetingMode);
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
      targetingMode,
      targetings,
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
