/**
 * SIDIF JAWA TIMUR - 2D INTERACTIVE LEAFLET MAP CONTROLLER
 * Menampilkan 38 Kabupaten/Kota dengan data agregat kasus difteri & cakupan imunisasi DPT-HB-Hib
 * Menggunakan Tile Esri World Light Gray Canvas (100% Bebas API Key)
 */

window.SIDIF_MAP = {
  mapInstance: null,
  geoJsonLayer: null,
  regionsData: {},
  selectedLayer: null,

  async init(containerId = "map-container") {
    const container = document.getElementById(containerId);
    if (!container) return;

    if (typeof L === "undefined") {
      console.warn("Leaflet belum siap atau sedang offline.");
      container.innerHTML = `
        <div class="h-full min-h-[350px] flex flex-col items-center justify-center p-6 text-center bg-slate-100 rounded-2xl border border-slate-200">
          <div class="w-12 h-12 rounded-full bg-emerald-100 text-[#0F7A4F] flex items-center justify-center mb-3 text-xl font-black">🗺️</div>
          <h4 class="font-bold text-slate-800 text-sm mb-1">Peta Interaktif 38 Kab/Kota</h4>
          <p class="text-xs text-slate-500 max-w-sm">Peta memerlukan file Leaflet yang berada di folder <code>vendor/leaflet.js</code>.</p>
        </div>
      `;
      return;
    }

    if (this.mapInstance) {
      this.mapInstance.remove();
      this.mapInstance = null;
    }

    // Koordinat Pusat Jawa Timur [-7.75, 112.5]
    this.mapInstance = L.map(containerId, {
      center: [-7.75, 112.5],
      zoom: 8,
      minZoom: 7,
      maxZoom: 12,
      scrollWheelZoom: true
    });

    // Tile basemap minimalis bersih (Esri World Light Gray Canvas - 100% Bebas API Key)
    L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}", {
      attribution: 'Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ',
      maxZoom: 16
    }).addTo(this.mapInstance);

    // Muat data wilayah dan GeoJSON
    await this.loadMapData();
  },

  async loadMapData() {
    try {
      // 1. Ambil data agregat wilayah (Prioritas: Objek Lokal Bebas CORS file://, fallback: fetch)
      let jsonWilayah = window.DATA_WILAYAH_JATIM;
      if (!jsonWilayah) {
        try {
          const respData = await fetch("data/data-wilayah.json");
          jsonWilayah = await respData.json();
        } catch (e) {
          console.warn("fetch data-wilayah gagal (CORS file:// atau offline):", e);
        }
      }
      
      if (jsonWilayah) {
        this.regionsData = {};
        this.rawMeta = jsonWilayah.meta;
        this.wilayahList = jsonWilayah.wilayah;
        jsonWilayah.wilayah.forEach(w => {
          const kNama = w.nama.toLowerCase();
          const kDisp = w.displayName.toLowerCase();
          this.regionsData[kNama] = w;
          this.regionsData[kDisp] = w;
          if (kNama === "kota batu" || kDisp === "kota batu") {
            this.regionsData["batu"] = w;
          }
        });
      }

      // 2. Ambil berkas GeoJSON batas 38 Kab/Kota Jawa Timur (Prioritas: Objek Lokal Bebas CORS file://, fallback: fetch)
      let geoJsonData = window.GEOJSON_JATIM;
      if (!geoJsonData) {
        try {
          const respGeo = await fetch("data/jatim-kabkota.geojson");
          geoJsonData = await respGeo.json();
        } catch (e) {
          console.warn("fetch geojson gagal (CORS file:// atau offline):", e);
        }
      }

      if (geoJsonData && this.mapInstance) {
        const self = this;
        this.geoJsonLayer = L.geoJSON(geoJsonData, {
          style: function(feature) {
            return self.getFeatureStyle(feature);
          },
          onEachFeature: function(feature, layer) {
            self.bindFeatureEvents(feature, layer);
          }
        });
        this.geoJsonLayer.addTo(this.mapInstance);

        // Sesuaikan tampilan agar pas di tengah seluruh wilayah Jawa Timur
        if (this.geoJsonLayer && typeof this.geoJsonLayer.getBounds === "function") {
          const bounds = this.geoJsonLayer.getBounds();
          if (bounds && typeof bounds.isValid === "function" && bounds.isValid()) {
            this.mapInstance.fitBounds(bounds, { padding: [15, 15] });
          }
        }

        // Default kartu samping: Ringkasan Jawa Timur & perbarui legenda
        this.showProvinceSummaryCard();
        this.updateLegendCounts();
      }

    } catch (err) {
      console.error("Gagal memuat peta Jawa Timur:", err);
    }
  },

  // Helper Perhitungan Metrik 4 Indikator Baku per Wilayah / Jawa Timur
  getRegionMetrics(regionName) {
    const allCases = window.SIDIF_STORE ? window.SIDIF_STORE.getCases({ statusAdmin: "Terverifikasi" }) : [];
    const cleanTarget = (regionName || "").replace(/^Kabupaten\s+/i, "").replace(/^Kota\s+/i, "").trim().toLowerCase();
    
    if (!regionName || cleanTarget === "all" || cleanTarget === "jawa timur" || cleanTarget === "seluruh jawa timur" || cleanTarget === "provinsi jawa timur") {
      const kasus = allCases.length;
      const positif = allCases.filter(c => c.hasilKultur === "Positif" || c.klasifikasiKlinis === "Difteri Konfirmasi Lab" || c.klasifikasiKlinis === "Konfirmasi Lab" || c.klasifikasiKlinis === "Difteri Konfirmasi Hubungan Epidemiologi").length;
      const ads = allCases.filter(c => c.adsDiberikan).length;
      const meninggal = allCases.filter(c => c.keadaanAkhir === "Meninggal Dunia").length;
      return { kasus, positif, ads, meninggal };
    }

    const regional = allCases.filter(c => {
      const cKab = (c.kabupaten || "").replace(/^Kabupaten\s+/i, "").replace(/^Kota\s+/i, "").trim().toLowerCase();
      return cKab === cleanTarget || cKab.includes(cleanTarget);
    });

    const kasus = regional.length;
    const positif = regional.filter(c => c.hasilKultur === "Positif" || c.klasifikasiKlinis === "Difteri Konfirmasi Lab" || c.klasifikasiKlinis === "Konfirmasi Lab" || c.klasifikasiKlinis === "Difteri Konfirmasi Hubungan Epidemiologi").length;
    const ads = regional.filter(c => c.adsDiberikan).length;
    const meninggal = regional.filter(c => c.keadaanAkhir === "Meninggal Dunia").length;
    return { kasus, positif, ads, meninggal };
  },

  // Helper Pencocokan Rekam Data Wilayah Bebas Ambiguitas (Kabupaten vs Kota)
  getRegionRecord(featureOrName) {
    if (!featureOrName) return null;
    if (typeof featureOrName === "object" && featureOrName.properties) {
      const p = featureOrName.properties;
      const disp = (p.displayName || "").toLowerCase();
      if (this.regionsData[disp]) return this.regionsData[disp];
      const type = (p.type || "").toLowerCase();
      const clean = (p.cleanName || p.name || "").toLowerCase();
      if (this.regionsData[`${type} ${clean}`]) return this.regionsData[`${type} ${clean}`];
      if (this.regionsData[clean]) return this.regionsData[clean];
    }
    const str = String(featureOrName).trim().toLowerCase();
    if (this.regionsData[str]) return this.regionsData[str];
    if (this.regionsData["kabupaten " + str]) return this.regionsData["kabupaten " + str];
    if (this.regionsData["kota " + str]) return this.regionsData["kota " + str];
    const clean = str.replace(/^kabupaten\s+/i, "").replace(/^kota\s+/i, "").trim();
    if (this.regionsData[clean]) return this.regionsData[clean];
    return null;
  },

  // Perbarui Angka dan Persentase pada Legenda Peta Depan (Biner Sesuai Arahan: Positif Lab vs Negatif/Non-KLB)
  updateLegendCounts() {
    let klbKabCount = 0;
    let nonKlbKabCount = 0;
    const totalKabKota = 38;

    const list = this.wilayahList || Object.values(this.regionsData);
    const uniqueMap = new Map();
    list.forEach(w => uniqueMap.set(w.displayName, w));

    uniqueMap.forEach(w => {
      if ((w.kasusKonfirmasi || 0) > 0) {
        klbKabCount++;
      } else {
        nonKlbKabCount++;
      }
    });

    const mProv = this.getRegionMetrics("Seluruh Jawa Timur");
    const fmt = (n) => (n || 0).toLocaleString("id-ID");

    const pKlb = ((klbKabCount / totalKabKota) * 100).toFixed(1).replace(".", ",");
    const pNonKlb = ((nonKlbKabCount / totalKabKota) * 100).toFixed(1).replace(".", ",");

    const elTotal = document.getElementById("legend-total-kasus");
    const elKlb = document.getElementById("legend-klb-count");
    const elNonKlb = document.getElementById("legend-nonklb-count");

    if (elTotal) elTotal.innerText = fmt(mProv.kasus);
    if (elKlb) elKlb.innerText = `${fmt(klbKabCount)} Kab/Kota (${pKlb}%)`;
    if (elNonKlb) elNonKlb.innerText = `${fmt(nonKlbKabCount)} Kab/Kota (${pNonKlb}%)`;
  },

  // Tampilkan Kartu Ringkasan Seluruh Provinsi Jawa Timur
  showProvinceSummaryCard() {
    const dataProvinsi = this.getRegionMetrics("Seluruh Jawa Timur");
    if (window.SIDIF_APP && typeof window.SIDIF_APP.updateRegionDetailCard === "function") {
      window.SIDIF_APP.updateRegionDetailCard(dataProvinsi, "Seluruh Jawa Timur (Provinsi)");
    }
  },

  // Fokus atau Zoom ke Wilayah Tertentu dari Dropdown
  focusRegion(regionName) {
    if (!this.geoJsonLayer || !this.mapInstance) return;

    if (!regionName || regionName === "all" || regionName === "Jawa Timur" || regionName === "Provinsi Jawa Timur") {
      this.mapInstance.closePopup();
      this.mapInstance.setView([-7.75, 112.5], 8);
      if (this.selectedLayer) {
        this.geoJsonLayer.resetStyle(this.selectedLayer);
        this.selectedLayer = null;
      }
      this.showProvinceSummaryCard();
      return;
    }

    const self = this;
    const targetRecord = this.getRegionRecord(regionName);
    const targetDisp = targetRecord ? targetRecord.displayName.toLowerCase() : regionName.toLowerCase();
    let targetLayer = null;

    this.geoJsonLayer.eachLayer(layer => {
      const pDisp = (layer.feature.properties.displayName || "").toLowerCase();
      if (pDisp === targetDisp || pDisp.includes(targetDisp) || targetDisp.includes(pDisp)) {
        targetLayer = layer;
      }
    });

    if (targetLayer) {
      if (this.selectedLayer) {
        this.geoJsonLayer.resetStyle(this.selectedLayer);
      }
      this.selectedLayer = targetLayer;
      targetLayer.setStyle({
        weight: 3.5,
        color: "#0F7A4F",
        fillOpacity: 0.95
      });
      targetLayer.bringToFront();

      this.mapInstance.fitBounds(targetLayer.getBounds(), {
        padding: [40, 40],
        maxZoom: 10
      });

      const displayName = targetLayer.feature.properties.displayName || targetLayer.feature.properties.name;
      const data = self.getRegionMetrics(displayName);
      window.SIDIF_APP.updateRegionDetailCard(data, displayName);
    }
  },

  // Perbarui Warna Peta Saat Filter Tahun & Bulan Berubah
  applyFilter(year, month) {
    if (!this.geoJsonLayer) return;

    // Reset hitungan kasus pada setiap wilayah
    Object.keys(this.regionsData).forEach(key => {
      this.regionsData[key].kasus = 0;
      this.regionsData[key].kasusKonfirmasi = 0;
      this.regionsData[key].kasusKlinis = 0;
    });

    // Ambil kasus yang cocok dengan filter tahun & bulan
    const allCases = window.SIDIF_STORE.getCases({ statusAdmin: "Terverifikasi" });
    const filtered = allCases.filter(c => {
      if (!c.tanggalOnset) return false;
      const d = new Date(c.tanggalOnset);
      const matchYear = (!year || year === "all") ? true : d.getFullYear().toString() === year.toString();
      const matchMonth = (!month || month === "all") ? true : (d.getMonth() + 1).toString() === month.toString();
      return matchYear && matchMonth;
    });

    // Hitung ulang per wilayah dari kasus terverifikasi
    const self = this;
    filtered.forEach(c => {
      const reg = self.getRegionRecord(c.kabupaten);
      if (reg) {
        if (c.klasifikasiKlinis === "Konfirmasi Lab" || c.hasilKultur === "Positif") {
          reg.kasusKonfirmasi = (reg.kasusKonfirmasi || 0) + 1;
        } else {
          reg.kasusKlinis = (reg.kasusKlinis || 0) + 1;
        }
        reg.kasus = (reg.kasusKonfirmasi || 0) + (reg.kasusKlinis || 0);
      }
    });

    // Terapkan ulang style warna pada poligon peta
    this.geoJsonLayer.eachLayer(function(layer) {
      const style = self.getFeatureStyle(layer.feature);
      layer.setStyle(style);
    });

    // Perbarui kartu detail wilayah yang aktif & angka legenda
    this.updateLegendCounts();
    if (this.selectedLayer) {
      const displayName = this.selectedLayer.feature.properties.displayName || this.selectedLayer.feature.properties.name;
      const data = this.getRegionMetrics(displayName);
      window.SIDIF_APP.updateRegionDetailCard(data, displayName);
    }
  },

  // Logika Pewarnaan Sesuai Arahan Pimpinan & PRD:
  // Garis batas antar wilayah dibuat lebih tipis (weight: 1) dan putus-putus (dashArray: '3, 4')
  // 1. MERAH: Ada kasus konfirmasi kultur lab positif (KLB)
  // 2. SOFT PEACH/AMBER: Ada kasus klinis tapi lab negatif / pending
  // 3. PUTIH: Tidak ada kasus sama sekali (0 Kasus / Bebas Difteri)
  getFeatureStyle(feature) {
    const data = this.getRegionRecord(feature) || { kasus: 0, kasusKonfirmasi: 0, kasusKlinis: 0 };

    // A. Merah: Positif Kultur Lab (KLB)
    if (data.kasusKonfirmasi > 0) {
      return {
        fillColor: "#DC2626",
        weight: 1,
        dashArray: "3, 4",
        opacity: 0.9,
        color: "#7F1D1D",
        fillOpacity: 0.85
      };
    }

    // B. Warna Soft Warm Peach/Amber: Kompatibel Klinis (Non-KLB Lab)
    if (data.kasusKlinis > 0 || data.kasus > 0) {
      return {
        fillColor: "#FED7AA",
        weight: 1,
        dashArray: "3, 4",
        opacity: 0.9,
        color: "#EA580C",
        fillOpacity: 0.85
      };
    }

    // C. Putih Bersih: Bebas Kasus (0 Kasus)
    return {
      fillColor: "#FFFFFF",
      weight: 1,
      dashArray: "3, 4",
      opacity: 0.85,
      color: "#94A3B8",
      fillOpacity: 0.9
    };
  },

  bindFeatureEvents(feature, layer) {
    const self = this;
    const displayName = feature.properties.displayName || feature.properties.name;
    const cleanName = (feature.properties.cleanName || feature.properties.name || "").toLowerCase();
    const fmt = (n) => (n || 0).toLocaleString("id-ID");

    // Tooltip Mengambang saat Hover
    const statsHover = self.getRegionMetrics(displayName);
    const tooltipText = `<strong>${displayName}</strong><br>Total Kasus: ${fmt(statsHover.kasus)} | Positif Lab: ${fmt(statsHover.positif)}`;
    layer.bindTooltip(tooltipText, { sticky: true, className: "text-xs font-sans" });

    // Event Hover & Click
    layer.on({
      mouseover: function(e) {
        const l = e.target;
        l.setStyle({
          weight: 2,
          color: "#0F7A4F",
          dashArray: "",
          fillOpacity: 0.95
        });
        l.bringToFront();
      },
      mouseout: function(e) {
        self.geoJsonLayer.resetStyle(e.target);
        if (self.selectedLayer) {
          self.selectedLayer.setStyle({ weight: 2.5, color: "#0F7A4F", dashArray: "" });
        }
      },
      click: function(e) {
        if (self.selectedLayer === e.target) {
          // Toggle off: klik ulang wilayah yang sama mengembalikan tampilan ke seluruh Provinsi Jatim
          self.geoJsonLayer.resetStyle(self.selectedLayer);
          self.selectedLayer = null;
          e.target.closePopup();
          if (window.SIDIF_APP && window.SIDIF_APP.resetToProvinceMap) {
            window.SIDIF_APP.resetToProvinceMap();
          }
          return;
        }

        if (self.selectedLayer) {
          self.geoJsonLayer.resetStyle(self.selectedLayer);
        }
        self.selectedLayer = e.target;
        self.selectedLayer.setStyle({
          weight: 2.5,
          color: "#0F7A4F",
          dashArray: ""
        });

        // Ambil metrik real-time 4 indikator saat diklik
        const m = self.getRegionMetrics(displayName);

        // Munculkan popup Leaflet dengan 4 rincian wajib bertitik ribuan
        const popupHtml = `
          <div class="p-2.5 font-sans min-w-[210px] text-xs">
            <div class="border-b border-slate-200 pb-1.5 mb-2">
              <h4 class="font-black text-sm text-slate-800 leading-tight">${displayName}</h4>
              <span class="text-[10px] font-bold px-1.5 py-0.5 rounded mt-0.5 inline-block ${m.positif > 0 ? 'bg-red-100 text-red-700' : (m.kasus > 0 ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-700')}">
                ${m.positif > 0 ? 'KLB Difteri (Konfirmasi Lab)' : (m.kasus > 0 ? 'Kompatibel Klinis' : 'Bebas Kasus (0 Kasus)')}
              </span>
            </div>
            <div class="space-y-1.5">
              <div class="flex justify-between items-center py-0.5 border-b border-slate-100">
                <span class="text-slate-600 font-medium">Jumlah Kasus:</span>
                <strong class="text-slate-900 font-black">${fmt(m.kasus)}</strong>
              </div>
              <div class="flex justify-between items-center py-0.5 border-b border-slate-100">
                <span class="text-slate-600 font-medium">Jumlah Positif:</span>
                <strong class="text-red-600 font-black">${fmt(m.positif)}</strong>
              </div>
              <div class="flex justify-between items-center py-0.5 border-b border-slate-100">
                <span class="text-slate-600 font-medium">Jumlah Penggunaan ADS:</span>
                <strong class="text-blue-700 font-black">${fmt(m.ads)}</strong>
              </div>
              <div class="flex justify-between items-center py-0.5">
                <span class="text-slate-600 font-medium">Jumlah Meninggal:</span>
                <strong class="text-slate-900 font-black">${fmt(m.meninggal)}</strong>
              </div>
            </div>
          </div>
        `;
        layer.bindPopup(popupHtml, { 
          maxWidth: 280, 
          closeButton: false, 
          offset: [0, -5],
          autoPan: true,
          autoPanPadding: [50, 50]
        }).openPopup();

        // Update Dropdown Wilayah & Filter Dashboard serta Kartu Rincian Samping
        if (window.SIDIF_APP && window.SIDIF_APP.onRegionSelectedFromMap) {
          window.SIDIF_APP.onRegionSelectedFromMap(displayName);
        } else {
          window.SIDIF_APP.updateRegionDetailCard(m, displayName);
        }
      }
    });
  }
};
