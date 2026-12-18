const imageInput = document.getElementById("imageInput");
const previewImage = document.getElementById("previewImage");
const cameraVideo = document.getElementById("cameraVideo");
const cameraPlaceholder = document.getElementById("cameraPlaceholder");
const cameraButton = document.getElementById("cameraButton");
const captureButton = document.getElementById("captureButton");
const scanButton = document.getElementById("scanButton");
const cameraFrame = document.getElementById("cameraFrame");
const progressWrap = document.getElementById("progressWrap");
const progressBar = document.getElementById("progressBar");
const progressText = document.getElementById("progressText");
const progressPercent = document.getElementById("progressPercent");
const emptyState = document.getElementById("emptyState");
const resultContent = document.getElementById("resultContent");
const ocrText = document.getElementById("ocrText");
const expiryResult = document.getElementById("expiryResult");
const expiryNote = document.getElementById("expiryNote");
const liveRegion = document.getElementById("liveRegion");

let selectedImage = null;
let cameraStream = null;
let historyItems = JSON.parse(localStorage.getItem("visionscan-history") || "[]");

function announce(message) { liveRegion.textContent = message; }

function showImage(file) {
  if (!file || !file.type.startsWith("image/")) return;
  selectedImage = file;
  const url = URL.createObjectURL(file);
  previewImage.src = url;
  previewImage.hidden = false;
  cameraVideo.hidden = true;
  cameraPlaceholder.hidden = true;
  scanButton.disabled = false;
  announce("Foto label siap dipindai.");
}

imageInput.addEventListener("change", (event) => showImage(event.target.files[0]));

cameraButton.addEventListener("click", async () => {
  if (cameraStream) {
    stopCamera();
    return;
  }
  try {
    cameraStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
    cameraVideo.srcObject = cameraStream;
    cameraVideo.hidden = false;
    previewImage.hidden = true;
    cameraPlaceholder.hidden = true;
    captureButton.hidden = false;
    cameraButton.textContent = "Tutup Kamera";
    scanButton.disabled = true;
    announce("Kamera aktif. Arahkan ke label lalu ambil foto.");
  } catch (error) {
    alert("Kamera tidak dapat dibuka. Izinkan akses kamera atau gunakan fitur Unggah Foto.");
  }
});

function stopCamera() {
  if (cameraStream) cameraStream.getTracks().forEach(track => track.stop());
  cameraStream = null;
  cameraVideo.srcObject = null;
  cameraVideo.hidden = true;
  captureButton.hidden = true;
  cameraButton.textContent = "Buka Kamera";
  if (!selectedImage) cameraPlaceholder.hidden = false;
}

captureButton.addEventListener("click", () => {
  if (!cameraVideo.videoWidth) return;
  const canvas = document.getElementById("captureCanvas");
  canvas.width = cameraVideo.videoWidth;
  canvas.height = cameraVideo.videoHeight;
  canvas.getContext("2d").drawImage(cameraVideo, 0, 0);
  canvas.toBlob(blob => {
    selectedImage = new File([blob], "hasil-kamera.jpg", { type: "image/jpeg" });
    previewImage.src = URL.createObjectURL(selectedImage);
    previewImage.hidden = false;
    stopCamera();
    scanButton.disabled = false;
    announce("Foto berhasil diambil dan siap dipindai.");
  }, "image/jpeg", 0.92);
});

function findExpiry(text) {
  const patterns = [
    /(?:EXP|ED|KEDALUWARSA|KADALUWARSA|BAIK\s+DIGUNAKAN\s+SEBELUM|BEST\s+BEFORE)\s*[:.]?\s*([0-3]?\d[\/.-][01]?\d[\/.-](?:20)?\d{2})/i,
    /(?:EXP|ED|KEDALUWARSA|KADALUWARSA|BAIK\s+DIGUNAKAN\s+SEBELUM|BEST\s+BEFORE)\s*[:.]?\s*((?:0?[1-9]|[12]\d|3[01])\s+[A-Z]+\s+20\d{2})/i,
    /(?:EXP|ED|KEDALUWARSA|KADALUWARSA|BEST\s+BEFORE)\s*[:.]?\s*((?:0?[1-9]|1[0-2])[\/.-]20\d{2})/i
  ];
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match) return match[1].trim();
  }
  return null;
}

scanButton.addEventListener("click", async () => {
  if (!selectedImage) return;
  if (!window.Tesseract) {
    alert("Pustaka OCR belum berhasil dimuat. Periksa koneksi internet lalu muat ulang halaman.");
    return;
  }
  scanButton.disabled = true;
  progressWrap.hidden = false;
  cameraFrame.classList.add("scanning");
  progressBar.style.width = "0%";
  progressText.textContent = "Membaca tulisan pada gambar...";
  progressPercent.textContent = "0%";
  announce("Proses pembacaan label dimulai.");
  try {
    const result = await Tesseract.recognize(selectedImage, "ind+eng", {
      logger: message => {
        if (message.status === "recognizing text") {
          const percent = Math.round((message.progress || 0) * 100);
          progressBar.style.width = percent + "%";
          progressPercent.textContent = percent + "%";
          progressText.textContent = "Mengenali teks...";
        }
      }
    });
    const text = result.data.text.trim();
    ocrText.value = text || "Tulisan belum berhasil dikenali. Coba foto ulang dengan pencahayaan lebih baik.";
    const expiry = findExpiry(text);
    expiryResult.textContent = expiry || "Tidak terdeteksi";
    expiryNote.textContent = expiry
      ? "Tanggal ini dikenali dari teks gambar. Cocokkan kembali dengan kemasan asli."
      : "OCR belum menemukan pola tanggal yang dikenali. Periksa kemasan secara langsung.";
    emptyState.hidden = true;
    resultContent.hidden = false;
    saveHistory(text, expiry);
    progressText.textContent = "Selesai";
    progressBar.style.width = "100%";
    progressPercent.textContent = "100%";
    announce("Pemindaian selesai. Hasil teks tersedia.");
  } catch (error) {
    alert("Pemindaian gagal. Pastikan gambar jelas dan koneksi internet tersedia, lalu coba lagi.");
    progressText.textContent = "Pemindaian gagal";
  } finally {
    scanButton.disabled = false;
    cameraFrame.classList.remove("scanning");
  }
});

function speak(text) {
  if (!text.trim()) {
    alert("Belum ada teks untuk dibacakan.");
    return;
  }
  if (!("speechSynthesis" in window)) {
    alert("Browser ini tidak mendukung fitur pembacaan suara.");
    return;
  }
  speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "id-ID";
  utterance.rate = 0.9;
  speechSynthesis.speak(utterance);
}
document.getElementById("speakButton").addEventListener("click", () => speak(ocrText.value));
document.getElementById("stopSpeakButton").addEventListener("click", () => speechSynthesis.cancel());

function saveHistory(text, expiry) {
  const item = {
    id: Date.now(),
    date: new Date().toLocaleString("id-ID"),
    preview: (text || "Tidak ada teks terbaca").slice(0, 100),
    text: text || "",
    expiry: expiry || "Tidak terdeteksi"
  };
  historyItems.unshift(item);
  historyItems = historyItems.slice(0, 10);
  localStorage.setItem("visionscan-history", JSON.stringify(historyItems));
  renderHistory();
}

function renderHistory() {
  const list = document.getElementById("historyList");
  if (!historyItems.length) {
    list.innerHTML = '<p class="history-empty">Belum ada riwayat pemindaian.</p>';
    return;
  }
  list.innerHTML = "";
  historyItems.forEach(item => {
    const row = document.createElement("div");
    row.className = "history-item";
    const details = document.createElement("div");
    const title = document.createElement("strong");
    title.textContent = item.preview || "Hasil pemindaian";
    const date = document.createElement("small");
    date.textContent = `${item.date} · Kedaluwarsa: ${item.expiry}`;
    details.append(title, date);
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "Buka";
    button.addEventListener("click", () => {
      ocrText.value = item.text;
      expiryResult.textContent = item.expiry;
      expiryNote.textContent = "Hasil dari riwayat pemindaian. Cocokkan dengan kemasan asli.";
      emptyState.hidden = true;
      resultContent.hidden = false;
      document.getElementById("resultContent").scrollIntoView({ behavior: "smooth", block: "start" });
    });
    row.append(details, button);
    list.append(row);
  });
}

document.getElementById("clearHistoryButton").addEventListener("click", () => {
  if (!confirm("Hapus semua riwayat pemindaian?")) return;
  historyItems = [];
  localStorage.removeItem("visionscan-history");
  renderHistory();
});
renderHistory();
