// ===============================
// KONFIGURASI SUPABASE
// ===============================
const SUPABASE_URL = "https://wirhhumzmqczivuqeysa.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_aeQlTxXLJm5JKdJnten1OQ_84k3oeyJ";

// Jangan pakai nama "supabase" (bentrok CDN)
const supabaseClient = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_ANON_KEY
);

let trendChart;
let airGaugeChart;
let latestData = [];

const gaugeBase = 500;
const refreshMs = 2500;

function formatClock(ts) {
  if (!ts) return "--:--";
  return new Date(ts).toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDateTime(ts) {
  if (!ts) return "-";
  return new Date(ts).toLocaleString("id-ID");
}

function getAirLevel(value) {
  if (Number.isNaN(value)) {
    return {
      label: "Tidak diketahui",
      color: "#9ca3af",
      glow: "#9ca3af",
    };
  }

  if (value <= 100) {
    return { label: "Baik", color: "#56c2b6", glow: "#56c2b6" };
  }

  if (value <= 200) {
    return { label: "Sedang", color: "#f4b942", glow: "#f4b942" };
  }

  if (value <= 300) {
    return { label: "Kurang Sehat", color: "#ff9f43", glow: "#ff9f43" };
  }

  return { label: "Tidak Sehat", color: "#ff6b6b", glow: "#ff6b6b" };
}

function ensureTrendChart(ctx, labels, tempData, humData) {
  if (trendChart) {
    trendChart.data.labels = labels;
    trendChart.data.datasets[0].data = tempData;
    trendChart.data.datasets[1].data = humData;
    trendChart.update();
    return;
  }

  trendChart = new Chart(ctx, {
    type: "line",
    data: {
      labels,
      datasets: [
        {
          label: "Suhu (°C)",
          data: tempData,
          borderColor: "#4c7cff",
          backgroundColor: "rgba(76, 124, 255, 0.2)",
          tension: 0.35,
          pointRadius: 3,
          pointBackgroundColor: "#4c7cff",
          fill: true,
        },
        {
          label: "Kelembaban (%)",
          data: humData,
          borderColor: "#56c2b6",
          backgroundColor: "rgba(86, 194, 182, 0.15)",
          tension: 0.35,
          pointRadius: 3,
          pointBackgroundColor: "#56c2b6",
          fill: true,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          labels: {
            color: "#c6d1e3",
          },
        },
      },
      scales: {
        x: {
          ticks: { color: "#8fa0b9" },
          grid: { color: "rgba(255, 255, 255, 0.05)" },
        },
        y: {
          ticks: { color: "#8fa0b9" },
          grid: { color: "rgba(255, 255, 255, 0.05)" },
        },
      },
    },
  });
}

function ensureGaugeChart(ctx, value, maxValue, level) {
  const safeValue = Number.isNaN(value) ? 0 : value;
  const remain = Math.max(maxValue - safeValue, 0);

  if (airGaugeChart) {
    airGaugeChart.data.datasets[0].data = [safeValue, remain];
    airGaugeChart.data.datasets[0].backgroundColor = [
      level.color,
      "rgba(255, 255, 255, 0.08)",
    ];
    airGaugeChart.update();
    return;
  }

  airGaugeChart = new Chart(ctx, {
    type: "doughnut",
    data: {
      labels: ["Level", "Sisa"],
      datasets: [
        {
          data: [safeValue, remain],
          backgroundColor: [level.color, "rgba(255, 255, 255, 0.08)"],
          borderWidth: 0,
          hoverOffset: 2,
          cutout: "70%",
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (context) => `${context.label}: ${context.formattedValue}`,
          },
        },
      },
    },
  });
}

// ===============================
// LOAD & RENDER DATA
// ===============================
async function loadLatestData() {
  const { data, error } = await supabaseClient
    .from("air_quality")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(10);

  if (error) {
    console.error("ERROR:", error);
    return;
  }

  if (!data || data.length === 0) {
    console.warn("Data kosong");
    return;
  }

  latestData = data;

  // === DATA TERBARU (CARD) ===
  const latest = data[0];
  const latestTemp = Number(latest.temperature);
  const latestHum = Number(latest.humidity);
  const latestAir = Number(latest.air_quality);

  document.getElementById("temp").textContent = `${
    Number.isNaN(latestTemp) ? "-" : latestTemp
  } °C`;

  document.getElementById("hum").textContent = `${
    Number.isNaN(latestHum) ? "-" : latestHum
  } %`;

  document.getElementById("air").textContent = Number.isNaN(latestAir)
    ? "-"
    : latestAir;

  const airLevel = getAirLevel(latestAir);
  const airStatusEl = document.getElementById("air-status");
  airStatusEl.textContent = `Status udara: ${airLevel.label}`;

  const badgeEl = document.getElementById("air-badge");
  badgeEl.textContent = airLevel.label;
  badgeEl.style.background = `${airLevel.color}33`;
  badgeEl.style.color = airLevel.color;

  const levelFill = document.getElementById("air-level");
  const allAirValues = data.map((row) => Number(row.air_quality) || 0);
  const maxObserved = Math.max(Number.isNaN(latestAir) ? 0 : latestAir, ...allAirValues);
  const maxValue = Math.max(gaugeBase, Math.ceil(maxObserved / 50) * 50);
  const ratio = Number.isNaN(latestAir) ? 0 : Math.min(latestAir / maxValue, 1);
  levelFill.style.width = `${Math.round(ratio * 100)}%`;
  levelFill.style.background = `linear-gradient(120deg, ${airLevel.color}, #f4b942)`;

  document.getElementById("last-updated").textContent = formatClock(
    latest.created_at
  );

  // === TABLE ===
  const tableBody = document.getElementById("data-table");
  tableBody.innerHTML = "";

  data.forEach((row) => {
    const tr = document.createElement("tr");

    tr.innerHTML = `
      <td>${formatDateTime(row.created_at)}</td>
      <td>${row.temperature ?? "-"}</td>
      <td>${row.humidity ?? "-"}</td>
      <td>${row.air_quality ?? "-"}</td>
    `;

    tableBody.appendChild(tr);
  });

  const chartData = [...data].reverse();
  const labels = chartData.map((row) => formatClock(row.created_at));
  const tempData = chartData.map((row) =>
    Number.isNaN(Number(row.temperature)) ? null : Number(row.temperature)
  );
  const humData = chartData.map((row) =>
    Number.isNaN(Number(row.humidity)) ? null : Number(row.humidity)
  );

  const trendCtx = document.getElementById("trendChart");
  const gaugeCtx = document.getElementById("airGauge");

  ensureTrendChart(trendCtx, labels, tempData, humData);
  ensureGaugeChart(gaugeCtx, latestAir, maxValue, airLevel);
}

function exportToXlsx() {
  if (!latestData || latestData.length === 0) {
    alert("Data belum tersedia untuk diexport.");
    return;
  }

  const rows = [...latestData].reverse().map((row, index) => ({
    No: index + 1,
    Waktu: formatDateTime(row.created_at),
    "Suhu (°C)": row.temperature ?? "-",
    "Kelembaban (%)": row.humidity ?? "-",
    "MQ-135": row.air_quality ?? "-",
  }));

  const sheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, "Monitoring");

  const filename = `monitoring_${new Date()
    .toISOString()
    .slice(0, 19)
    .replace(/[:T]/g, "-")}.xlsx`;

  XLSX.writeFile(workbook, filename);
}

// ===============================
// JALANKAN SETELAH DOM SIAP
// ===============================
document.addEventListener("DOMContentLoaded", () => {
  loadLatestData();
  setInterval(loadLatestData, refreshMs);

  const exportBtn = document.getElementById("export-xlsx");
  exportBtn.addEventListener("click", exportToXlsx);
});
