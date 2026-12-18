// Mission 1o2 — release.html signature pads, age check + submit guard

// Draws onto a canvas with mouse/finger and remembers whether anything was drawn.
function createSignaturePad(canvas, clearBtn) {
  var ctx = canvas.getContext("2d");
  var pad = { hasSignature: false, canvas: canvas };
  var drawing = false;
  var lastX = 0, lastY = 0;

  pad.resize = function () {
    var dpr = window.devicePixelRatio || 1;
    var rect = canvas.getBoundingClientRect();
    if (!rect.width) return; // not visible yet
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineWidth = 2.2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#2f1f63";
    pad.hasSignature = false;
  };

  pad.clear = function () {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    pad.hasSignature = false;
  };

  function pointFromEvent(e) {
    var rect = canvas.getBoundingClientRect();
    var clientX = e.clientX !== undefined ? e.clientX : (e.touches && e.touches[0].clientX);
    var clientY = e.clientY !== undefined ? e.clientY : (e.touches && e.touches[0].clientY);
    return { x: clientX - rect.left, y: clientY - rect.top };
  }

  canvas.addEventListener("pointerdown", function (e) {
    e.preventDefault();
    drawing = true;
    pad.hasSignature = true;
    var p = pointFromEvent(e);
    lastX = p.x;
    lastY = p.y;
  });
  canvas.addEventListener("pointermove", function (e) {
    if (!drawing) return;
    e.preventDefault();
    var p = pointFromEvent(e);
    ctx.beginPath();
    ctx.moveTo(lastX, lastY);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    lastX = p.x;
    lastY = p.y;
  });
  window.addEventListener("pointerup", function () { drawing = false; });
  canvas.addEventListener("pointerleave", function () { drawing = false; });
  if (clearBtn) clearBtn.addEventListener("click", pad.clear);

  pad.resize();
  return pad;
}

function canvasToBlob(canvas) {
  return new Promise(function (resolve) { canvas.toBlob(resolve, "image/png"); });
}

// Age in whole years from a YYYY-MM-DD string, or null if invalid.
function ageFromDob(value) {
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || "");
  if (!m) return null;
  var y = +m[1], mo = +m[2], d = +m[3];
  var now = new Date();
  var age = now.getFullYear() - y;
  if (now.getMonth() + 1 < mo || (now.getMonth() + 1 === mo && now.getDate() < d)) age--;
  return age;
}

function todayIso() {
  var t = new Date();
  return t.getFullYear() + "-" + String(t.getMonth() + 1).padStart(2, "0") + "-" + String(t.getDate()).padStart(2, "0");
}

document.addEventListener("DOMContentLoaded", function () {
  var canvas = document.getElementById("signatureCanvas");
  if (!canvas) return;

  var signerPad = createSignaturePad(canvas, document.getElementById("clearSignature"));
  var guardianPad = createSignaturePad(
    document.getElementById("guardianCanvas"),
    document.getElementById("clearGuardianSignature")
  );

  // Date display + hidden field
  var dateDisplay = document.getElementById("dateDisplay");
  var dateHidden = document.getElementById("dateSignedHidden");
  var formatted = new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
  if (dateDisplay) dateDisplay.textContent = formatted;
  if (dateHidden) dateHidden.value = formatted;

  // Date of birth → show parent/guardian section for under-18 signers
  var dobInput = document.getElementById("rDob");
  var guardianSection = document.getElementById("guardianSection");
  var minorNotice = document.getElementById("minorNotice");
  var guardianFields = ["gName", "gRelationship", "gAgree"].map(function (id) { return document.getElementById(id); });
  var isMinor = false;

  dobInput.max = todayIso();
  dobInput.min = "1900-01-01";

  function updateMinorState() {
    var age = ageFromDob(dobInput.value);
    var nowMinor = age !== null && age >= 0 && age < 18;
    if (nowMinor === isMinor) return;
    isMinor = nowMinor;
    guardianSection.hidden = !isMinor;
    minorNotice.hidden = !isMinor;
    guardianFields.forEach(function (el) {
      el.disabled = !isMinor;
      el.required = isMinor;
    });
    if (isMinor) guardianPad.resize();
    else guardianPad.clear();
  }
  dobInput.addEventListener("input", updateMinorState);
  dobInput.addEventListener("change", updateMinorState);
  updateMinorState();

  // Guard submission: require drawn signature(s), then submit via fetch
  // as real PNG files (not giant base64 strings) to the Netlify Function.
  var form = document.getElementById("releaseForm");
  var submitBtn = document.getElementById("releaseSubmitBtn");
  var errorBox = document.getElementById("formError");
  var sigErrors = [];

  function clearSigErrors() {
    sigErrors.forEach(function (el) { el.remove(); });
    sigErrors = [];
  }
  function showSigError(pad, message) {
    var el = document.createElement("div");
    el.style.color = "#c0392b";
    el.style.fontSize = "0.85rem";
    el.style.marginTop = "-2px";
    el.style.marginBottom = "14px";
    el.textContent = message;
    pad.canvas.closest(".signature-wrap").insertAdjacentElement("afterend", el);
    sigErrors.push(el);
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    clearSigErrors();

    var age = ageFromDob(dobInput.value);
    if (age === null || age < 0 || age > 125) {
      dobInput.setCustomValidity("Please enter a valid date of birth.");
      dobInput.reportValidity();
      dobInput.setCustomValidity("");
      return;
    }

    var firstMissing = null;
    if (!signerPad.hasSignature) {
      showSigError(signerPad, "Please draw your signature before submitting.");
      firstMissing = signerPad;
    }
    if (isMinor && !guardianPad.hasSignature) {
      showSigError(guardianPad, "A parent or legal guardian must sign before submitting.");
      firstMissing = firstMissing || guardianPad;
    }
    if (firstMissing) {
      firstMissing.canvas.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }

    if (errorBox) { errorBox.hidden = true; errorBox.textContent = ""; }
    if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = "Submitting..."; }

    Promise.all([
      canvasToBlob(signerPad.canvas),
      isMinor ? canvasToBlob(guardianPad.canvas) : Promise.resolve(null)
    ])
      .then(function (blobs) {
        var formData = new FormData(form);
        formData.append("signature", blobs[0], "signature.png");
        if (blobs[1]) formData.append("guardianSignature", blobs[1], "guardian-signature.png");
        return fetch("/api/submit-release", { method: "POST", body: formData });
      })
      .then(function (res) {
        return res.json().then(function (data) { return { ok: res.ok, data: data }; });
      })
      .then(function (result) {
        if (result.ok) {
          window.location.href = "release-thank-you.html";
        } else {
          throw new Error((result.data && result.data.error) || "Something went wrong. Please try again.");
        }
      })
      .catch(function (err) {
        if (errorBox) {
          errorBox.textContent = err.message || "Something went wrong. Please try again.";
          errorBox.hidden = false;
          errorBox.scrollIntoView({ behavior: "smooth", block: "center" });
        }
        if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = "Sign & Submit Release"; }
      });
  });
});
