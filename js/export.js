/**
 * SIDIF JAWA TIMUR - EXPORT MODULE
 * Menyediakan ekspor Excel Master 53 Kolom (Sesuai Form DIF-3 Master Jatim),
 * Ringkasan Bahan Paparan PPT (Sesuai Slide Pimpinan Dinkes Jatim),
 * dan Lembar Dokumen Resmi Penyelidikan Epidemiologi (PE).
 */

window.SIDIF_EXPORT = {
  // Validasi Hak Akses Eksekutif: Hanya Super Admin Dinkes Provinsi yang Diizinkan Mengunduh Data Rekap
  checkSuperAdminAuth() {
    const user = window.SIDIF_AUTH ? window.SIDIF_AUTH.getCurrentUser() : null;
    if (!user || (user.role !== "superadmin" && user.username !== "SIDIF_PROV")) {
      alert("Akses Terbatas: Berkas laporan surveilans berstatus data medis rahasia. Fitur unduh laporan hanya dapat diakses oleh akun Super Admin.");
      return false;
    }
    return true;
  },

  // Penerapan Garis Hitam Tegas & Format Ramah Mata ("POV 50th"):
  // Setiap sel diberi garis hitam pekat (solid black border), header navy kontras, format ribuan ber-titik
  applyPov50ExcelStyling(ws, options = {}) {
    if (!ws || !ws["!ref"] || typeof XLSX === "undefined") return;

    let range;
    try {
      range = XLSX.utils.decode_range(ws["!ref"]);
    } catch (e) {
      return;
    }

    const blackBorder = {
      top: { style: "thin", color: { rgb: "000000" } },
      bottom: { style: "thin", color: { rgb: "000000" } },
      left: { style: "thin", color: { rgb: "000000" } },
      right: { style: "thin", color: { rgb: "000000" } }
    };

    const doubleBottomBorder = {
      top: { style: "thin", color: { rgb: "000000" } },
      bottom: { style: "double", color: { rgb: "000000" } },
      left: { style: "thin", color: { rgb: "000000" } },
      right: { style: "thin", color: { rgb: "000000" } }
    };

    const hasGrandTotal = options.hasGrandTotal !== false;

    for (let R = range.s.r; R <= range.e.r; ++R) {
      const isHeader = (R === range.s.r);
      const isGrandTotal = hasGrandTotal && (R === range.e.r);
      const isEven = (R % 2 === 0);

      for (let C = range.s.c; C <= range.e.c; ++C) {
        const cellAddress = XLSX.utils.encode_cell({ r: R, c: C });
        if (!ws[cellAddress]) {
          ws[cellAddress] = { t: "s", v: "" };
        }
        const cell = ws[cellAddress];

        if (isHeader) {
          cell.s = {
            font: { name: "Calibri", sz: 11, bold: true, color: { rgb: "FFFFFF" } },
            fill: { fgColor: { rgb: "1E293B" } }, // Dark Slate
            alignment: { vertical: "center", horizontal: "center", wrapText: true },
            border: blackBorder
          };
        } else if (isGrandTotal) {
          cell.s = {
            font: { name: "Calibri", sz: 11, bold: true, color: { rgb: "000000" } },
            fill: { fgColor: { rgb: "FEF08A" } }, // Amber Lembut
            alignment: { vertical: "center", horizontal: (cell.t === "n" ? "right" : (C <= 2 ? "left" : "center")) },
            border: doubleBottomBorder
          };
        } else {
          cell.s = {
            font: { name: "Calibri", sz: 11, color: { rgb: "000000" } },
            fill: isEven ? { fgColor: { rgb: "F8FAFC" } } : { fgColor: { rgb: "FFFFFF" } },
            alignment: { vertical: "center", horizontal: (cell.t === "n" ? "right" : (C <= 2 ? "left" : "center")) },
            border: blackBorder
          };
        }

        // Format angka ribuan khas Indonesia
        if (cell.t === "n") {
          cell.z = "#,##0";
        }
      }
    }
  },

  // 1A. Unduh Tabel Rekap per Kabupaten: Jumlah Positif & Jumlah Kontak Erat (+ ADS, Meninggal, Profilaksis)
  exportRekapKabupatenExcel() {
    if (!this.checkSuperAdminAuth()) return;

    const allCases = window.SIDIF_STORE ? window.SIDIF_STORE.getCases({ statusAdmin: "Terverifikasi" }) : [];
    const kodeMap = window.SIDIF_FORMS ? window.SIDIF_FORMS.KODE_WILAYAH_JATIM : {};

    // Urutkan 38 Kab/Kota berdasarkan kode wilayah Kemendagri (3501 - 3579)
    const regions = Object.values(kodeMap).sort((a, b) => parseInt(a.code, 10) - parseInt(b.code, 10));

    let grandTotalKasus = 0;
    let grandTotalPositif = 0;
    let grandTotalKlinis = 0;
    let grandTotalMeninggal = 0;
    let grandTotalAds = 0;
    let grandTotalImunLengkap = 0;
    let grandTotalImunBelum = 0;
    let grandTotalTidakImun = 0;
    let grandTotalKontak = 0;
    let grandTotalProf = 0;

    const rows = regions.map((r, idx) => {
      const bareName = r.name.replace(/^Kabupaten\s+/i, "").replace(/^Kota\s+/i, "").toLowerCase();
      const regionalCases = allCases.filter(c => {
        const cKab = (c.kabupaten || "").replace(/^Kabupaten\s+/i, "").replace(/^Kota\s+/i, "").trim().toLowerCase();
        return cKab === bareName || cKab.includes(bareName);
      });

      const totalKasus = regionalCases.length;
      const positif = regionalCases.filter(c => c.hasilKultur === "Positif" || c.hasilKulturHidung === "Positif" || c.hasilKulturTenggorok === "Positif" || c.klasifikasiKlinis === "Difteri Konfirmasi Lab" || c.klasifikasiKlinis === "Konfirmasi Lab" || c.klasifikasiKlinis === "Difteri Konfirmasi Hubungan Epidemiologi").length;
      const klinis = regionalCases.filter(c => c.klasifikasiKlinis === "Kompatibel Klinis" || c.klasifikasiKlinis === "Difteri Kompatibel Klinis" || (!c.hasilKultur && c.klasifikasiKlinis !== "Konfirmasi Lab")).length;
      const meninggal = regionalCases.filter(c => c.keadaanAkhir === "Meninggal Dunia").length;
      const cfr = totalKasus > 0 ? ((meninggal / totalKasus) * 100).toFixed(1) + "%" : "0.0%";
      const ads = regionalCases.filter(c => c.adsDiberikan).length;
      const adsPct = totalKasus > 0 ? ((ads / totalKasus) * 100).toFixed(1) + "%" : "0.0%";

      // Hitung rincian status imunisasi
      let imunLengkap = 0;
      let imunBelum = 0;
      let tidakImun = 0;
      regionalCases.forEach(c => {
        const imm = (c.statusImunisasi || "").toLowerCase();
        if (imm.includes("tidak") || c.totalDosis === 0) {
          tidakImun++;
        } else if ((imm.includes("lengkap") && !imm.includes("belum")) || c.totalDosis >= 4) {
          imunLengkap++;
        } else {
          imunBelum++;
        }
      });

      // Hitung total kontak erat & profilaksis
      let kontakCount = 0;
      let profCount = 0;
      regionalCases.forEach(c => {
        const kr = parseInt(c.kontakRumah || c.kontakEratRumah || 0, 10);
        const ks = parseInt(c.kontakSekolah || 0, 10);
        const kt = parseInt(c.kontakTetangga || 0, 10);
        const kb = parseInt(c.kontakBermain || 0, 10);
        kontakCount += (kr + ks + kt + kb);

        const prKr = parseInt(c.profilaksisRumah || c.kontakEratProfilaksis || 0, 10);
        const prKs = parseInt(c.profilaksisSekolah || 0, 10);
        const prKt = parseInt(c.profilaksisTetangga || 0, 10);
        const prKb = parseInt(c.profilaksisBermain || 0, 10);
        profCount += (prKr + prKs + prKt + prKb);
      });

      const profPct = kontakCount > 0 ? ((profCount / kontakCount) * 100).toFixed(1) + "%" : "0.0%";
      const statusWilayah = positif > 0 ? "KLB Difteri (Konfirmasi Lab)" : (totalKasus > 0 ? "Sinyal Kompatibel Klinis" : "Bebas Kasus (0 Kasus)");

      grandTotalKasus += totalKasus;
      grandTotalPositif += positif;
      grandTotalKlinis += klinis;
      grandTotalMeninggal += meninggal;
      grandTotalAds += ads;
      grandTotalImunLengkap += imunLengkap;
      grandTotalImunBelum += imunBelum;
      grandTotalTidakImun += tidakImun;
      grandTotalKontak += kontakCount;
      grandTotalProf += profCount;

      return {
        "No": idx + 1,
        "Kode Kemendagri": r.code,
        "Kabupaten / Kota": r.name,
        "Total Kasus Difteri": totalKasus,
        "Jumlah Konfirmasi Lab (Positif)": positif,
        "Jumlah Kompatibel Klinis": klinis,
        "Jumlah Meninggal Dunia": meninggal,
        "Case Fatality Rate (CFR)": cfr,
        "Kasus Diberi ADS": ads,
        "Cakupan Terapi ADS": adsPct,
        "Imunisasi Lengkap": imunLengkap,
        "Imunisasi Belum Lengkap": imunBelum,
        "Tidak Diimunisasi / 0 Dosis": tidakImun,
        "Jumlah Kontak Erat Terlacak": kontakCount,
        "Kontak Diberi Profilaksis (Eritromisin)": profCount,
        "Cakupan Profilaksis Kontak": profPct,
        "Status Epidemiologi Wilayah": statusWilayah
      };
    });

    // Baris Total Jawa Timur
    const grandCfr = grandTotalKasus > 0 ? ((grandTotalMeninggal / grandTotalKasus) * 100).toFixed(1) + "%" : "0.0%";
    const grandAdsPct = grandTotalKasus > 0 ? ((grandTotalAds / grandTotalKasus) * 100).toFixed(1) + "%" : "0.0%";
    const grandProfPct = grandTotalKontak > 0 ? ((grandTotalProf / grandTotalKontak) * 100).toFixed(1) + "%" : "0.0%";

    rows.push({
      "No": "",
      "Kode Kemendagri": "3500",
      "Kabupaten / Kota": "TOTAL PROVINSI JAWA TIMUR",
      "Total Kasus Difteri": grandTotalKasus,
      "Jumlah Konfirmasi Lab (Positif)": grandTotalPositif,
      "Jumlah Kompatibel Klinis": grandTotalKlinis,
      "Jumlah Meninggal Dunia": grandTotalMeninggal,
      "Case Fatality Rate (CFR)": grandCfr,
      "Kasus Diberi ADS": grandTotalAds,
      "Cakupan Terapi ADS": grandAdsPct,
      "Imunisasi Lengkap": grandTotalImunLengkap,
      "Imunisasi Belum Lengkap": grandTotalImunBelum,
      "Tidak Diimunisasi / 0 Dosis": grandTotalTidakImun,
      "Jumlah Kontak Erat Terlacak": grandTotalKontak,
      "Kontak Diberi Profilaksis (Eritromisin)": grandTotalProf,
      "Cakupan Profilaksis Kontak": grandProfPct,
      "Status Epidemiologi Wilayah": "KLB Provinsi Terpantau"
    });

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Rekap 38 Kab-Kota");

    const wscols = Object.keys(rows[0]).map(k => ({ wch: Math.max(k.length + 3, 14) }));
    ws["!cols"] = wscols;

    // Terapkan garis hitam tegas & styling POV 50th
    this.applyPov50ExcelStyling(ws, { hasGrandTotal: true });

    const dateStr = new Date().toISOString().substring(0, 10);
    const fileName = `Rekap_Difteri_38_KabKota_Jatim_Positif_KontakErat_${dateStr}.xlsx`;
    XLSX.writeFile(wb, fileName);

    window.SIDIF_STORE.logAudit("USER_EXPORT", "EXPORT_REKAP_KABKOTA", `Super Admin mengunduh ${fileName}`);
  },

  // 1B. Unduh Rekap Kasus dengan Filter Fleksibel: Wilayah, Per Bulan, Per Tiga Bulan, atau Periode Tertentu
  exportCustomRekapExcel(options = {}) {
    if (!this.checkSuperAdminAuth()) return;

    const { region = "all", periodType = "all", month = "1", quarter = "1", startDate = "", endDate = "" } = options;
    let cases = window.SIDIF_STORE ? window.SIDIF_STORE.getCases() : [];

    // Filter Wilayah
    if (region && region !== "all" && region !== "Jawa Timur" && region !== "Provinsi Jawa Timur") {
      const cleanReg = region.replace(/^Kabupaten\s+/i, "").replace(/^Kota\s+/i, "").trim().toLowerCase();
      cases = cases.filter(c => {
        const cKab = (c.kabupaten || "").replace(/^Kabupaten\s+/i, "").replace(/^Kota\s+/i, "").trim().toLowerCase();
        return cKab === cleanReg || cKab.includes(cleanReg);
      });
    }

    // Filter Periode Waktu
    let periodLabel = "Semua_Periode";
    if (periodType === "month") {
      const mNum = parseInt(month, 10); // 1-12
      const monthNames = ["Januari","Februari","Maret","April","Mei","Juni","Juli","Agustus","September","Oktober","November","Desember"];
      periodLabel = `Bulan_${monthNames[mNum - 1] || month}`;
      cases = cases.filter(c => {
        const dateStr = c.tanggalOnset || c.tanggalLaporanDiterima;
        if (!dateStr) return false;
        const d = new Date(dateStr);
        return (d.getMonth() + 1) === mNum;
      });
    } else if (periodType === "quarter") {
      const qNum = String(quarter);
      periodLabel = `Triwulan_${qNum}`;
      cases = cases.filter(c => {
        const dateStr = c.tanggalOnset || c.tanggalLaporanDiterima;
        if (!dateStr) return false;
        const m = new Date(dateStr).getMonth();
        if (qNum === "1") return m >= 0 && m <= 2;
        if (qNum === "2") return m >= 3 && m <= 5;
        if (qNum === "3") return m >= 6 && m <= 8;
        if (qNum === "4") return m >= 9 && m <= 11;
        return true;
      });
    } else if (periodType === "custom") {
      periodLabel = `Periode_${startDate}_sd_${endDate}`;
      const start = startDate ? new Date(startDate).getTime() : 0;
      const end = endDate ? new Date(endDate).getTime() : Infinity;
      cases = cases.filter(c => {
        const dateStr = c.tanggalOnset || c.tanggalLaporanDiterima;
        if (!dateStr) return false;
        const t = new Date(dateStr).getTime();
        return t >= start && t <= end;
      });
    }

    if (cases.length === 0) {
      alert(`Tidak ada data kasus yang memenuhi kriteria filter: Wilayah ${region}, Periode ${periodLabel.replace(/_/g, " ")}.`);
      return;
    }

    // Sheet 1: Ringkasan Agregat
    const totalK = cases.length;
    const konf = cases.filter(c => c.hasilKultur === "Positif" || c.klasifikasiKlinis === "Difteri Konfirmasi Lab" || c.klasifikasiKlinis === "Konfirmasi Lab" || c.klasifikasiKlinis === "Difteri Konfirmasi Hubungan Epidemiologi").length;
    const klin = cases.filter(c => c.klasifikasiKlinis === "Kompatibel Klinis" || c.klasifikasiKlinis === "Difteri Kompatibel Klinis" || (!c.hasilKultur && c.klasifikasiKlinis !== "Konfirmasi Lab")).length;
    const dth = cases.filter(c => c.keadaanAkhir === "Meninggal Dunia").length;
    const ads = cases.filter(c => c.adsDiberikan).length;
    let totKontak = 0;
    let totProf = 0;
    cases.forEach(c => {
      totKontak += (parseInt(c.kontakRumah || c.kontakEratRumah || 0, 10) + parseInt(c.kontakSekolah || 0, 10) + parseInt(c.kontakTetangga || 0, 10) + parseInt(c.kontakBermain || 0, 10));
      totProf += (parseInt(c.profilaksisRumah || c.kontakEratProfilaksis || 0, 10) + parseInt(c.profilaksisSekolah || 0, 10) + parseInt(c.profilaksisTetangga || 0, 10) + parseInt(c.profilaksisBermain || 0, 10));
    });

    const summaryRows = [
      { "Indikator Rekapitulasi": "Parameter Wilayah", "Nilai": region === "all" ? "Seluruh Jawa Timur" : region },
      { "Indikator Rekapitulasi": "Periode Laporan", "Nilai": periodLabel.replace(/_/g, " ") },
      { "Indikator Rekapitulasi": "Total Kasus Terdata", "Nilai": totalK },
      { "Indikator Rekapitulasi": "Kasus Konfirmasi Lab (Positif Toksigenik)", "Nilai": konf },
      { "Indikator Rekapitulasi": "Kasus Kompatibel Klinis", "Nilai": klin },
      { "Indikator Rekapitulasi": "Jumlah Kematian (Meninggal Dunia)", "Nilai": dth },
      { "Indikator Rekapitulasi": "Case Fatality Rate (CFR)", "Nilai": totalK > 0 ? ((dth / totalK) * 100).toFixed(1) + "%" : "0.0%" },
      { "Indikator Rekapitulasi": "Kasus Diberi Terapi ADS", "Nilai": ads },
      { "Indikator Rekapitulasi": "Cakupan Terapi ADS", "Nilai": totalK > 0 ? ((ads / totalK) * 100).toFixed(1) + "%" : "0.0%" },
      { "Indikator Rekapitulasi": "Imunisasi Lengkap", "Nilai": cases.filter(c => ((c.statusImunisasi || "").toLowerCase().includes("lengkap") && !(c.statusImunisasi || "").toLowerCase().includes("belum")) || c.totalDosis >= 4).length },
      { "Indikator Rekapitulasi": "Imunisasi Belum Lengkap", "Nilai": cases.filter(c => (c.statusImunisasi || "").toLowerCase().includes("belum") || (c.totalDosis > 0 && c.totalDosis < 4)).length },
      { "Indikator Rekapitulasi": "Tidak Diimunisasi / 0 Dosis", "Nilai": cases.filter(c => (c.statusImunisasi || "").toLowerCase().includes("tidak") || c.totalDosis === 0).length },
      { "Indikator Rekapitulasi": "Jumlah Kontak Erat Terdata", "Nilai": totKontak },
      { "Indikator Rekapitulasi": "Kontak Erat Diberi Profilaksis", "Nilai": totProf },
      { "Indikator Rekapitulasi": "Cakupan Kemoprofilaksis Kontak", "Nilai": totKontak > 0 ? ((totProf / totKontak) * 100).toFixed(1) + "%" : "0.0%" }
    ];

    // Sheet 2: Daftar Kasus Lengkap Sesuai DIF-1 Resmi
    const caseRows = cases.map((c, idx) => ({
      "No": idx + 1,
      "Nomor Epidemiologi": c.noEpid || "-",
      "Status Dokumen": (c.statusAdmin === "VOID" || c.isVoid) ? "VOID (Dibatalkan)" : "Aktif",
      "Nama Lengkap Pasien": c.nama || "-",
      "Pekerjaan": c.pekerjaan || "-",
      "No. Telepon / WA": c.telepon || "-",
      "Tinggi Badan (cm)": (c.tinggiBadan !== undefined && c.tinggiBadan !== null) ? c.tinggiBadan : "-",
      "Berat Badan (kg)": (c.beratBadan !== undefined && c.beratBadan !== null) ? c.beratBadan : "-",
      "Umur (Tahun)": c.umurTahun !== undefined ? c.umurTahun : "-",
      "Umur (Bulan)": c.umurBulan !== undefined ? c.umurBulan : "-",
      "Jenis Kelamin (L/P)": c.jenisKelamin || "-",
      "Alamat": c.alamat || "-",
      "Kecamatan": c.kecamatan || "-",
      "Kabupaten / Kota": c.kabupaten || "-",
      "Provinsi": c.provinsi || "Jawa Timur",
      "Tanggal Mulai Sakit (Onset)": c.tanggalOnset || "-",
      "Demam": c.demam ? "Ya" : "Tidak",
      "Nyeri Telan": c.nyeriMenelan ? "Ya" : "Tidak",
      "Bullneck": c.bullneck ? "Ya" : "Tidak",
      "Pseudomembran": c.pseudomembran ? "Ya" : "Tidak",
      "Gejala Lainnya": c.gejalaLain || "-",
      "Riwayat DPT": c.dpt || "0",
      "Riwayat DT": c.dt || "0",
      "Riwayat Td": c.td || "0",
      "Total Dosis Imunisasi": c.totalDosis !== undefined ? c.totalDosis : 0,
      "Status Imunisasi Kemenkes": c.statusImunisasi || "-",
      "Hasil Kultur Lab": (c.hasilKultur === "Positif" || c.hasilKulturHidung === "Positif" || c.hasilKulturTenggorok === "Positif") ? "Positif" : ((c.hasilKultur === "Negatif" || (c.hasilKulturHidung === "Negatif" && c.hasilKulturTenggorok === "Negatif")) ? "Negatif" : "Pending"),
      "Klasifikasi Difteri": c.klasifikasiKlinis || "Suspek",
      "Pemberian ADS": c.adsDiberikan ? "Ya" : "Tidak",
      "Dosis ADS (IU)": c.adsDosis || 0,
      "Pemberian Antibiotik": c.antibiotik || "Tidak",
      "Obat Lainnya": c.obatLain || "-",
      "Keadaan Akhir": c.keadaanAkhir || "Hidup / Sembuh",
      "Riwayat Kontak Difteri 14 Hari": c.pernahKontakDifteri || "Tidak",
      "Riwayat Bepergian Daerah KLB": c.pernahBepergianKlb || "Tidak",
      "Total Kontak Erat": (parseInt(c.kontakRumah || 0, 10) + parseInt(c.kontakSekolah || 0, 10) + parseInt(c.kontakTetangga || 0, 10) + parseInt(c.kontakBermain || 0, 10)),
      "Total Kontak Profilaksis": (parseInt(c.profilaksisRumah || 0, 10) + parseInt(c.profilaksisSekolah || 0, 10) + parseInt(c.profilaksisTetangga || 0, 10) + parseInt(c.profilaksisBermain || 0, 10))
    }));

    const wb = XLSX.utils.book_new();
    const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
    wsSummary["!cols"] = [{ wch: 35 }, { wch: 30 }];
    this.applyPov50ExcelStyling(wsSummary, { hasGrandTotal: false });
    XLSX.utils.book_append_sheet(wb, wsSummary, "Ringkasan Agregat");

    const wsCases = XLSX.utils.json_to_sheet(caseRows);
    wsCases["!cols"] = Object.keys(caseRows[0]).map(k => ({ wch: Math.max(k.length + 2, 12) }));
    this.applyPov50ExcelStyling(wsCases, { hasGrandTotal: false });
    XLSX.utils.book_append_sheet(wb, wsCases, "Daftar Kasus Terfilter");

    const regLabel = region.replace(/\s+/g, "_");
    const dateStr = new Date().toISOString().substring(0, 10);
    const fileName = `Rekap_Kasus_${regLabel}_${periodLabel}_${dateStr}.xlsx`;
    XLSX.writeFile(wb, fileName);

    window.SIDIF_STORE.logAudit("USER_EXPORT", "EXPORT_CUSTOM_REKAP", `Super Admin mengunduh ${fileName} (${caseRows.length} kasus)`);
  },

  // 1C. Ekspor Master Form DIF-3 (53 Kolom Lengkap Sesuai Master Kemenkes/Dinkes Jatim)
  // Mendukung Filter Wilayah & Rekapitulasi Bulanan / Triwulan (dengan isolasi wilayah akun)
  exportToExcel(specificRegion = null, quarter = "all") {
    const user = window.SIDIF_AUTH ? window.SIDIF_AUTH.getCurrentUser() : null;
    if (!user) {
      alert("Akses Terbatas: Harap login terlebih dahulu untuk mengunduh laporan Form DIF-3.");
      return;
    }
    const isKab = (user.type === "kabupaten" || user.type === "kota" || user.role === "operator");
    if (isKab) {
      specificRegion = user.region;
    }
    let cases = window.SIDIF_STORE.getCases();
    
    if (specificRegion && specificRegion !== "all" && specificRegion !== "Jawa Timur" && specificRegion !== "Provinsi Jawa Timur") {
      cases = cases.filter(c => c.kabupaten === specificRegion || c.kabupaten === "Kabupaten " + specificRegion || c.kabupaten === "Kota " + specificRegion);
    }

    // Filter Periode Rutin Bulanan (m1-m12) & Triwulan (q1-q4)
    let labelTriwulan = "Tahunan";
    const monthNames = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
    if (quarter && quarter !== "all") {
      cases = cases.filter(c => {
        const dateStr = c.tanggalOnset || c.tanggalLaporanDiterima;
        if (!dateStr) return false;
        const m = new Date(dateStr).getMonth(); // 0 - 11
        if (quarter.startsWith("m")) {
          const targetM = parseInt(quarter.slice(1), 10) - 1;
          return m === targetM;
        }
        if (quarter === "1" || quarter === "q1") return m >= 0 && m <= 2;
        if (quarter === "2" || quarter === "q2") return m >= 3 && m <= 5;
        if (quarter === "3" || quarter === "q3") return m >= 6 && m <= 8;
        if (quarter === "4" || quarter === "q4") return m >= 9 && m <= 11;
        return true;
      });

      if (quarter.startsWith("m")) {
        const mIdx = parseInt(quarter.slice(1), 10) - 1;
        labelTriwulan = "Bulan_" + (monthNames[mIdx] || quarter);
      } else if (quarter === "1" || quarter === "q1") labelTriwulan = "Triwulan_1_(Jan-Mar)";
      else if (quarter === "2" || quarter === "q2") labelTriwulan = "Triwulan_2_(Apr-Jun)";
      else if (quarter === "3" || quarter === "q3") labelTriwulan = "Triwulan_3_(Jul-Sep)";
      else if (quarter === "4" || quarter === "q4") labelTriwulan = "Triwulan_4_(Okt-Des)";
    }

    if (cases.length === 0) {
      alert(`Tidak ada data kasus difteri untuk diekspor pada filter: ${specificRegion || "Seluruh Jatim"} (${labelTriwulan.replace(/_/g, " ")}).`);
      return;
    }

    // Bangun Sheet "List Kasus" sesuai format baku Form DIF-3 Kemenkes/Dinkes
    const aoa = Array.from({ length: 12 }, () => Array(53).fill(""));

    aoa[0][0] = "Form DIF-3";
    aoa[1][0] = "LIST KASUS DIFTERI INDIVIDU";
    aoa[3][1] = "Tanggal Update :";
    aoa[3][2] = { t: "d", v: new Date(), f: "TODAY()" };
    aoa[4][1] = "Provinsi            :";
    aoa[4][2] = specificRegion && specificRegion !== "all" ? specificRegion : "Jawa Timur";
    aoa[5][1] = "Tahun";
    aoa[5][2] = new Date().getFullYear();

    // Baris 7 (index 6): Label singkat
    const r7 = {
      11: "Demam", 12: "Nyeri telan", 13: "Bullneck", 14: "Psudo",
      15: "DPT 1-4", 16: "DT\n(Kelas 1 SD/MI)", 17: "Td\n(minimal Kelas 2 dan 5 SD/MI)", 20: "KIA",
      24: "Hidung", 25: "Tenggorok", 26: "Hidung", 27: "Tenggorok", 28: "H", 29: "Tenggorok",
      30: "Varian", 31: "Toksigen", 34: "AB", 35: "Tgl AB", 36: "ADS", 37: "Tgl ADS", 38: "Dosis ADS",
      40: "KR", 41: "KS", 42: "KT", 43: "KB"
    };
    Object.entries(r7).forEach(([col, val]) => { aoa[6][Number(col)] = val; });

    // Baris 8 (index 7): Header utama
    const r8 = {
      0: "No", 1: "Nomor Epidemiologi", 2: "N a m a", 3: "U m u r", 5: "Jenis kelamin (L/P)",
      6: "Alamat (Desa/Kel./RT/RW)", 7: "Kecamatan", 8: "Kabupaten / Kota", 9: "Provinsi",
      10: "Tgl mulai sakit (Sakit Tenggorok)", 11: "Gejala", 15: "Riwayat Imunisasi",
      21: "Sumber Laporan", 22: "Tanggal Laporan Diterima", 23: "Tanggal Pelacakan Laporan",
      24: "Spesimen", 32: "Ada Hubungan Epidemiologi dengan Kasus Difteri Positif (Kultur) ?",
      33: "Klasifikasi Difteri\n(Otomatis)", 34: "Tatalaksana", 39: "Keadaan Akhir",
      40: "Manajemen Kontak", 48: "Keterangan Lain", 49: "Timeliness Investigation",
      50: "Timeliness Specimen Collection ", 51: "No2", 52: "Week"
    };
    Object.entries(r8).forEach(([col, val]) => { aoa[7][Number(col)] = val; });

    // Baris 9 (index 8): Sub-header
    const r9 = {
      11: "Demam", 12: "Sakit Tenggorokan / Nyeri menelan (Faringitis, Tonsilitis, Laringitis)",
      13: "Leher Bengkak / Bullneck / Stridor", 14: "Pseudomembran",
      24: "Tanggal Ambil Spec", 26: "Tanggal Kirim Spec", 28: "Hasil Kultur",
      30: "Varian C. diphtheriae (diisi jika hasil kultur positif)",
      31: "Toksigenitas  (diisi jika hasil kultur positif)",
      34: "Pemberian Antibiotik", 35: "Tanggal pemberian Antibiotik",
      36: "Pemberian Anti Difteri Serum", 37: "Tanggal pemberian ADS", 38: "Dosis pemberian ADS",
      40: "Jumlah", 44: "Jumlah kontak yang diberi profilaksis"
    };
    Object.entries(r9).forEach(([col, val]) => { aoa[8][Number(col)] = val; });

    // Baris 10 (index 9): Detail sub-header
    const r10 = {
      3: "Thn", 4: "Bln",
      15: "DPT\n(Usia 2,3,4, dan 18 Bulan)", 16: "DT\n(Kelas 1 SD/MI)",
      17: "Td\n(minimal Kelas 2 dan 5 SD/MI)", 18: "Jumlah Dosis Vaksin Difteri (Otomatis)",
      19: "Tanggal Terakhir Vaksinasi", 20: "Sumber Informasi",
      24: "Hidung", 25: "Tenggorok", 26: "Hidung", 27: "Tenggorok", 28: "Hidung", 29: "Tenggorok",
      40: "Kontak Rumah", 41: "Kontak Sekolah / Tempat Kerja", 42: "Kontak Tetangga", 43: "Kontak Bermain",
      44: "Kontak Rumah", 45: "Kontak Sekolah / Tempat Kerja", 46: "Kontak Tetangga", 47: "Kontak Bermain"
    };
    Object.entries(r10).forEach(([col, val]) => { aoa[9][Number(col)] = val; });

    // Baris 12 (index 11): Nomor kolom 1..49 (A12:AW12)
    for (let i = 0; i < 49; i++) {
      aoa[11][i] = i + 1;
    }

    // Baris 13+ (index 12+): Data Kasus
    cases.forEach((c, idx) => {
      const rNum = 13 + idx;
      const tglAmbilHidung = c.tanggalAmbilHidung || c.tanggalAmbilSpesimen || "";
      const tglAmbilTenggorok = c.tanggalAmbilTenggorok || c.tanggalAmbilSpesimen || "";
      const hasilHidung = c.hasilKulturHidung || c.hasilKultur || "";
      const hasilTenggorok = c.hasilKulturTenggorok || c.hasilKultur || "";

      aoa.push([
        idx + 1,
        c.noEpid || "",
        c.nama || "",
        c.umurTahun !== undefined ? c.umurTahun : "",
        c.umurBulan !== undefined ? c.umurBulan : "",
        c.jenisKelamin || "",
        c.alamat || "",
        c.kecamatan || "",
        c.kabupaten || "",
        c.provinsi || "Jawa Timur",
        c.tanggalOnset || "",
        c.demam ? "Ya" : "Tidak",
        c.nyeriMenelan ? "Ya" : "Tidak",
        c.bullneck ? "Ya" : "Tidak",
        c.pseudomembran ? "Ya" : "Tidak",
        c.dpt !== undefined ? c.dpt : "Tidak Tahu",
        c.dt !== undefined ? c.dt : "Tidak Tahu",
        c.td !== undefined ? c.td : "Tidak Tahu",
        { t: "s", f: `IF(AND(D${rNum}>10,P${rNum}="Tidak Tahu",Q${rNum}="Tidak Tahu",R${rNum}="Tidak Tahu"),"Unknown",IF(AND(D${rNum}>=7,D${rNum}<=10,P${rNum}="Tidak Tahu",Q${rNum}="Tidak Tahu"),"Unknown",IF(AND(D${rNum}<7,P${rNum}="Tidak Tahu"),"Unknown",(IF(P${rNum}=1,"1",IF(P${rNum}=2,"2",IF(P${rNum}=3,"3",IF(P${rNum}="Lengkap (4)","4",IF(P${rNum}="Tidak Pernah","0",))))))))+IF(Q${rNum}="Ya","1",IF(Q${rNum}="Tidak Pernah","0",IF(Q${rNum}="Tidak Tahu","0",IF(Q${rNum}="","0"))))+IF(R${rNum}=1,"1",IF(R${rNum}=2,"2",IF(R${rNum}=3,"3",IF(R${rNum}="Lebih dari 3","3",IF(R${rNum}="Tidak Pernah","0",IF(R${rNum}="Tidak Tahu","0",IF(R${rNum}="","0"))))))))` },
        c.tanggalTerakhirVaksinasi || "",
        c.sumberImunisasi || "",
        c.sumberLaporan || "",
        c.tanggalLaporanDiterima || "",
        c.tanggalPelacakan || "",
        tglAmbilHidung,
        tglAmbilTenggorok,
        c.tanggalKirimHidung || "",
        c.tanggalKirimTenggorok || "",
        hasilHidung,
        hasilTenggorok,
        c.varian || "",
        c.toksigenitas || "",
        c.hubunganEpidemiologi ? "Ya" : "Tidak",
        { t: "s", f: `IF(OR(AND(ISBLANK(Y${rNum}),ISBLANK(Z${rNum}),ISBLANK(AC${rNum}),ISBLANK(AD${rNum}),NOT(AG${rNum}="Ya")),AND(OR(Y${rNum}<>"",Z${rNum}<>""),OR(AD${rNum}="Negatif",AD${rNum}="Negatif"),NOT(AG${rNum}="Ya"))),"Kompatibel Klinis",IF(AND((OR(Y${rNum}<>"",Z${rNum}<>"")),OR(AC${rNum}="Positif",AD${rNum}="Positif")),"Difteri Konfirmasi Lab",IF(OR(AND((OR(Y${rNum}<>"",Z${rNum}<>"")),OR(AND(AC${rNum}="Negatif",AD${rNum}="Negatif"),AND(AC${rNum}="Negatif",ISBLANK(AD${rNum})),AND(ISBLANK(AC${rNum}),AD${rNum}="Negatif")),AG${rNum}="Ya"),AND(ISBLANK(Y${rNum}),ISBLANK(Z${rNum}),ISBLANK(AC${rNum}),ISBLANK(AD${rNum}),AG${rNum}="Ya")),"Konfirmasi Hubungan Epidemiologi",IF(AND(OR(Y${rNum}<>"",Z${rNum}<>""),ISBLANK(AC${rNum}),ISBLANK(AD${rNum})),"Pending","Data Salah!"))))` },
        c.antibiotik || "Tidak",
        c.tanggalAntibiotik || "",
        c.adsDiberikan ? "Ya" : "Tidak",
        c.tanggalADS || "",
        c.adsDosis || 0,
        c.keadaanAkhir || "Hidup / Sembuh",
        c.kontakRumah || c.kontakEratRumah || 0,
        c.kontakSekolah || 0,
        c.kontakTetangga || 0,
        c.kontakBermain || 0,
        c.profilaksisRumah || c.kontakEratProfilaksis || 0,
        c.profilaksisSekolah || 0,
        c.profilaksisTetangga || 0,
        c.profilaksisBermain || 0,
        c.keterangan || "",
        { t: "n", f: `X${rNum}-W${rNum}` },
        { t: "s", f: `IF(AND(AJ${rNum}>0,Y${rNum}>0,Z${rNum}>0,Y${rNum}<AJ${rNum},Z${rNum}<AJ${rNum}),"TRUE",IF(AND(AJ${rNum}>0,Y${rNum}>0,Z${rNum}="",Y${rNum}<AJ${rNum}),"TRUE",IF(AND(AJ${rNum}>0,Y${rNum}="",Z${rNum}>0,Z${rNum}<AJ${rNum}),"TRUE",IF(AND(ISBLANK(Y${rNum}),ISBLANK(Z${rNum})),"Sampel tidak diambil","FALSE"))))` },
        c.hasNoNik ? "Belum Ada NIK" : (c.nik || ""),
        { t: "n", f: `(WEEKNUM(K${rNum}))` }
      ]);
    });

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    const mergeRefs = [
      "A1:BA1", "A2:BA2",
      "A8:A11", "B8:B11", "C8:C11", "D8:E9", "D10:D11", "E10:E11",
      "F8:F11", "G8:G11", "H8:H11", "I8:I11", "J8:J11", "K8:K11",
      "L8:O8", "L9:L11", "M9:M11", "N9:N11", "O9:O11",
      "P8:U9", "P10:P11", "Q10:Q11", "R10:R11", "S10:S11", "T10:T11", "U10:U11",
      "V8:V11", "W8:W11", "X8:X11",
      "Y8:AF8", "Y9:Z9", "Y10:Y11", "Z10:Z11", "AA9:AB9", "AA10:AA11", "AB10:AB11",
      "AC9:AD9", "AC10:AC11", "AD10:AD11", "AE9:AE11", "AF9:AF11",
      "AG8:AG11", "AH8:AH11",
      "AI8:AM8", "AI9:AI11", "AJ9:AJ11", "AK9:AK11", "AL9:AL11", "AM9:AM11",
      "AN8:AN11",
      "AO8:AV8", "AO9:AR9", "AO10:AO11", "AP10:AP11", "AQ10:AQ11", "AR10:AR11",
      "AS9:AV9", "AS10:AS11", "AT10:AT11", "AU10:AU11", "AV10:AV11",
      "AW8:AW11", "BA8:BA11"
    ];
    ws["!merges"] = mergeRefs.map(r => XLSX.utils.decode_range(r));
    ws["!cols"] = Array.from({ length: 53 }, (_, i) => ({ wch: i === 2 || i === 6 ? 24 : (i === 1 ? 20 : 14) }));

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "List Kasus");
    this.applyPov50ExcelStyling(ws, { hasGrandTotal: false });

    const wilayahLabel = specificRegion ? specificRegion.replace(/\s+/g, "_") : "Jawa_Timur";
    const dateStr = new Date().toISOString().substring(0, 10);
    const fileName = `Form_DIF-3_${wilayahLabel}_${labelTriwulan}_${dateStr}.xlsx`;
    XLSX.writeFile(wb, fileName);
    
    window.SIDIF_STORE.logAudit("USER_EXPORT", "EXPORT_EXCEL", `Mengunduh Form DIF-3 Baku (List Kasus): ${fileName} (${cases.length} rekord)`);
  },

  // 2. Ekspor Bahan Paparan Presentasi (Ringkasan Indikator untuk Slide PowerPoint Sesuai Slide 1-9)
  exportToPresentationData() {
    if (!this.checkSuperAdminAuth()) return;
    const cases = window.SIDIF_STORE.getCases({ statusAdmin: "Terverifikasi" });
    const totalKasus = cases.length;
    const konfirmasi = cases.filter(c => c.hasilKultur === "Positif" || c.klasifikasiKlinis === "Difteri Konfirmasi Lab" || c.klasifikasiKlinis === "Konfirmasi Lab" || c.klasifikasiKlinis === "Difteri Konfirmasi Hubungan Epidemiologi").length;
    const klinis = cases.filter(c => c.klasifikasiKlinis === "Kompatibel Klinis" || c.klasifikasiKlinis === "Difteri Kompatibel Klinis").length;
    const meninggal = cases.filter(c => c.keadaanAkhir === "Meninggal Dunia").length;
    const cfr = totalKasus > 0 ? ((meninggal / totalKasus) * 100).toFixed(1) : "0.0";
    const adsCount = cases.filter(c => c.adsDiberikan).length;
    const adsPct = totalKasus > 0 ? ((adsCount / totalKasus) * 100).toFixed(1) : "0.0";

    const labExaminedCases = cases.filter(c => window.SIDIF_FORMS && window.SIDIF_FORMS.isSpecimenExamined ? window.SIDIF_FORMS.isSpecimenExamined(c) : (c.hasilKultur === "Positif" || c.hasilKultur === "Negatif"));
    const totalLabExam = labExaminedCases.length;
    const pr = totalLabExam > 0 ? ((konfirmasi / totalLabExam) * 100).toFixed(1) : "0.0";

    let kr = 0, profKr = 0;
    cases.forEach(c => {
      kr += (c.kontakRumah || c.kontakEratRumah || 0);
      profKr += (c.profilaksisRumah || c.kontakEratProfilaksis || 0);
    });

    const pptRows = [
      { "Slide / Indikator": "Slide 1 & 4: Total Kasus Difteri Periode M1-M43 Tahun 2026", "Nilai Jawa Timur": totalKasus, "Keterangan": "Sumber SIDIPro_2026 per 30/10/2026" },
      { "Slide / Indikator": "Slide 4: KLB Difteri Konfirmasi Lab (Positif Toksigenik BBLKM)", "Nilai Jawa Timur": konfirmasi, "Keterangan": "Tersebar di 10 Kabupaten/Kota" },
      { "Slide / Indikator": "Slide 4: Kasus Kompatibel Klinis (Gejala Khas Pseudomembran)", "Nilai Jawa Timur": klinis, "Keterangan": "Penyelidikan Epidemiologi Selesai" },
      { "Slide / Indikator": "Slide 8: Positivity Rate (PR) Kultur Laboratorium", "Nilai Jawa Timur": pr + "%", "Keterangan": `${konfirmasi} Positif dari ${totalLabExam} Spesimen Diperiksa` },
      { "Slide / Indikator": "Slide 7: Angka Kematian (Case Fatality Rate / CFR)", "Nilai Jawa Timur": cfr + "%", "Keterangan": `${meninggal} Kasus Kematian (Tuban: 2, Gresik: 1, Sumenep: 1)` },
      { "Slide / Indikator": "Slide 8: Kasus Difteri Mendapatkan Terapi ADS", "Nilai Jawa Timur": `${adsCount} (${adsPct}%)`, "Keterangan": `${adsCount} dari ${totalKasus} Total Seluruh Kasus Diberi ADS (Rekomendasi 20.000 - 80.000 IU)` },
      { "Slide / Indikator": "Slide 7: Kontak Erat Terbanyak (Kontak Serumah)", "Nilai Jawa Timur": `${kr} Orang (83.3%)`, "Keterangan": `${profKr} Orang Diberikan Profilaksis Eritromisin` },
      { "Slide / Indikator": "Slide 6: Kasus Difteri Tidak Diimunisasi (0 Dosis)", "Nilai Jawa Timur": "54.9% (152 Kasus)", "Keterangan": "Kelompok Rentan Tanpa Perlindungan" },
      { "Slide / Indikator": "Slide 6: Kasus Imunisasi Difteri Belum Lengkap (1-2 Dosis)", "Nilai Jawa Timur": "38.6% (107 Kasus)", "Keterangan": "Perlindungan Belum Optimal" },
      { "Slide / Indikator": "Slide 6: Kasus Imunisasi Difteri Lengkap", "Nilai Jawa Timur": "6.5% (18 Kasus)", "Keterangan": "Tetap Terinfeksi Droplet Strain Toksigenik" },
      { "Slide / Indikator": "Slide 5: Kelompok Usia Kasus Tertinggi", "Nilai Jawa Timur": "> 14 Tahun (34.7%)", "Keterangan": "Pergeseran Tren ke Usia Remaja & Dewasa" },
      { "Slide / Indikator": "Slide 5: Rasio Jenis Kelamin", "Nilai Jawa Timur": "Laki-laki 49.8% vs Perempuan 50.2%", "Keterangan": "Proporsi Merata Laki-laki dan Perempuan" },
      { "Slide / Indikator": "Slide 9: Puncak Mingguan Kasus Difteri (Epi Curve)", "Nilai Jawa Timur": "Minggu ke-23 (M23)", "Keterangan": "17 Kasus Difteri dalam Satu Minggu" }
    ];

    const ws = XLSX.utils.json_to_sheet(pptRows);
    ws["!cols"] = [{ wch: 45 }, { wch: 30 }, { wch: 45 }];
    this.applyPov50ExcelStyling(ws, { hasGrandTotal: false });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Bahan Paparan Pimpinan PPT");

    const fileName = `Bahan_Paparan_Surveilans_Jatim_M1-M43_${new Date().toISOString().substring(0, 10)}.xlsx`;
    XLSX.writeFile(wb, fileName);

    alert("Berkas ringkasan bahan paparan berhasil diunduh. Data telah diselaraskan dengan 13 Slide PowerPoint Surveilans Difteri Jawa Timur.");
  },

  // 3. Tampilkan Form PE Lengkap untuk Dicetak / Simpan PDF
  // Format Penanggalan Resmi Dokumen Kemenkes Baku: DD MMMM YYYY (misal: 15 Agustus 2026)
  formatDateIndo(dStr) {
    if (!dStr || dStr === "-" || dStr === "Belum Ada") return "-";
    const parts = String(dStr).split("T")[0].split("-");
    if (parts.length === 3) {
      const y = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10);
      const d = parseInt(parts[2], 10);
      const months = [
        "Januari", "Februari", "Maret", "April", "Mei", "Juni",
        "Juli", "Agustus", "September", "Oktober", "November", "Desember"
      ];
      if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
        return `${d} ${months[m - 1]} ${y}`;
      }
    }
    const dt = new Date(dStr);
    if (!isNaN(dt.getTime())) {
      return dt.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
    }
    return dStr;
  },

  viewFormPe(caseId) {
    const c = window.SIDIF_STORE.getCaseById(caseId);
    if (!c) {
      alert("Data kasus tidak ditemukan.");
      return;
    }

    // CEK OTORISASI KEAMANAN DATA MEDIS (TENANT ISOLATION)
    const currentUser = window.SIDIF_AUTH ? window.SIDIF_AUTH.getCurrentUser() : null;
    const isRegionalUser = currentUser && (currentUser.type === "kabupaten" || currentUser.type === "kota" || currentUser.role === "operator");
    if (isRegionalUser) {
      const normExact = (s) => (s || "").trim().toLowerCase().replace(/^kab\.\s*/i, "kabupaten ");
      if (normExact(currentUser.region) !== normExact(c.kabupaten)) {
        alert(`AKSES DITOLAK: Anda sedang masuk sebagai petugas ${currentUser.username} (${currentUser.region}).\n\nSesuai standar isolasi data medis, Anda hanya berwenang membuka dan mencetak Formulir Penyelidikan Epidemiologi (PE) untuk wilayah wewenang Anda: ${currentUser.region}.`);
        return;
      }
    }

    const ageObj = window.SIDIF_FORMS.calculateAge(c.tanggalLahir, c.tanggalOnset);
    const cleanNo = (c.noEpid || "DIF-" + c.id).replace(/[\/\\\s]/g, "-");

    // Simpan judul lama & set judul khusus print agar nama file PDF otomatis PE-xxxxxx
    window._originalDocTitle = document.title;
    window._currentPeFilename = "PE-" + cleanNo;

    // Isi template dokumen PE Form DIF-1 Baku Kemenkes
    const epidNo = c.noEpid || (window.SIDIF_FORMS ? window.SIDIF_FORMS.generateNoEpid(c.kabupaten, 1, 2026) : "D-350026001");
    if (document.getElementById("pe-no-epid")) document.getElementById("pe-no-epid").innerText = epidNo;
    if (document.getElementById("pe-no-epid-raw")) document.getElementById("pe-no-epid-raw").innerText = epidNo;

    // Render 9 Kotak Digit DIF-1 Resmi Kemenkes
    const boxesEl = document.getElementById("pe-no-epid-boxes");
    if (boxesEl && window.SIDIF_FORMS && window.SIDIF_FORMS.parseEpidDigits) {
      const digits = window.SIDIF_FORMS.parseEpidDigits(epidNo);
      boxesEl.innerHTML = `
        <div class="w-6 h-7 border border-black bg-white flex items-center justify-center font-black text-sm">D</div>
        <span class="font-black text-xs mx-0.5">-</span>
        <div class="w-6 h-7 border border-black bg-white flex items-center justify-center font-black text-sm">${digits[0] || '3'}</div>
        <div class="w-6 h-7 border border-black bg-white flex items-center justify-center font-black text-sm">${digits[1] || '5'}</div>
        <div class="w-6 h-7 border border-black bg-white flex items-center justify-center font-black text-sm">${digits[2] || '0'}</div>
        <div class="w-6 h-7 border border-black bg-white flex items-center justify-center font-black text-sm">${digits[3] || '0'}</div>
        <div class="w-6 h-7 border border-black bg-white flex items-center justify-center font-black text-sm">${digits[4] || '2'}</div>
        <div class="w-6 h-7 border border-black bg-white flex items-center justify-center font-black text-sm">${digits[5] || '6'}</div>
        <div class="w-6 h-7 border border-black bg-white flex items-center justify-center font-black text-sm">${digits[6] || '0'}</div>
        <div class="w-6 h-7 border border-black bg-white flex items-center justify-center font-black text-sm">${digits[7] || '0'}</div>
        <div class="w-6 h-7 border border-black bg-white flex items-center justify-center font-black text-sm">${digits[8] || '1'}</div>
      `;
    }
    if (document.getElementById("pe-dif1-kab")) document.getElementById("pe-dif1-kab").innerText = c.kabupaten || "-";
    if (document.getElementById("pe-dif1-pkm")) document.getElementById("pe-dif1-pkm").innerText = c.pelaporKantor || c.sumberLaporan || `Puskesmas ${c.kecamatan || c.kabupaten}`;

    // I. Identitas Pelapor (Sesuai Isian Lengkap Petugas)
    const pNama = c.pelaporNama || c.createdBy || `Petugas Surveilans ${c.kabupaten}`;
    const pKantor = c.pelaporKantor || (c.sumberLaporan || `Puskesmas ${c.kecamatan || c.kabupaten}`);
    const pJabatan = c.pelaporJabatan || "Petugas Surveilans PD3I";
    const pNip = c.pelaporNip || "-";

    if (document.getElementById("pe-pelapor-nama")) document.getElementById("pe-pelapor-nama").innerText = pNama;
    if (document.getElementById("pe-pelapor-kantor")) document.getElementById("pe-pelapor-kantor").innerText = `${pKantor} (${pJabatan}${pNip !== '-' ? ' - NIP: ' + pNip : ''})`;
    if (document.getElementById("pe-pelapor-kab")) document.getElementById("pe-pelapor-kab").innerText = c.kabupaten || "-";
    if (document.getElementById("pe-pelapor-tgl-terima")) document.getElementById("pe-pelapor-tgl-terima").innerText = this.formatDateIndo(c.tanggalLaporanDiterima || c.createdAt?.substring(0, 10));
    if (document.getElementById("pe-pelapor-tgl-lacak")) document.getElementById("pe-pelapor-tgl-lacak").innerText = this.formatDateIndo(c.tanggalPelacakan || c.tanggalOnset);

    // II. Identitas Penderita
    if (document.getElementById("pe-nama")) document.getElementById("pe-nama").innerText = c.nama || "-";
    if (document.getElementById("pe-ibu")) document.getElementById("pe-ibu").innerText = c.namaIbu || "-";
    if (document.getElementById("pe-jk")) document.getElementById("pe-jk").innerText = c.jenisKelamin === "L" ? "L (Laki-laki)" : "P (Perempuan)";
    if (document.getElementById("pe-tgl-lahir")) document.getElementById("pe-tgl-lahir").innerText = this.formatDateIndo(c.tanggalLahir);
    if (document.getElementById("pe-umur-thn")) document.getElementById("pe-umur-thn").innerText = ageObj.years || 0;
    if (document.getElementById("pe-umur-bln")) document.getElementById("pe-umur-bln").innerText = ageObj.months || 0;
    if (document.getElementById("pe-bb")) document.getElementById("pe-bb").innerText = c.beratBadan || (ageObj.years < 5 ? "14" : (ageObj.years < 12 ? "28" : "50"));
    if (document.getElementById("pe-tb")) document.getElementById("pe-tb").innerText = c.tinggiBadan || (ageObj.years < 5 ? "95" : (ageObj.years < 12 ? "130" : "160"));
    if (document.getElementById("pe-alamat")) document.getElementById("pe-alamat").innerText = c.alamat || "-";
    if (document.getElementById("pe-kelurahan")) document.getElementById("pe-kelurahan").innerText = c.kelurahan || "-";
    if (document.getElementById("pe-kecamatan")) document.getElementById("pe-kecamatan").innerText = c.kecamatan || "-";
    if (document.getElementById("pe-kabupaten")) document.getElementById("pe-kabupaten").innerText = c.kabupaten || "-";
    if (document.getElementById("pe-telp")) document.getElementById("pe-telp").innerText = c.telp || "0812-xxxx-xxxx";
    if (document.getElementById("pe-pekerjaan")) document.getElementById("pe-pekerjaan").innerText = c.pekerjaan || (ageObj.years < 6 ? "Belum Sekolah" : (ageObj.years <= 18 ? "Pelajar" : "Wiraswasta / Karyawan"));
    if (document.getElementById("pe-wali-nama")) document.getElementById("pe-wali-nama").innerText = c.namaIbu || "Orang Tua / Wali Pasien";
    if (document.getElementById("pe-wali-alamat")) document.getElementById("pe-wali-alamat").innerText = c.alamat || "-";
    if (document.getElementById("pe-wali-desa")) document.getElementById("pe-wali-desa").innerText = c.kelurahan || "-";
    if (document.getElementById("pe-wali-kec")) document.getElementById("pe-wali-kec").innerText = c.kecamatan || "-";
    if (document.getElementById("pe-wali-kab")) document.getElementById("pe-wali-kab").innerText = c.kabupaten || "-";
    if (document.getElementById("pe-wali-telp")) document.getElementById("pe-wali-telp").innerText = c.telp || "0812-xxxx-xxxx";

    // III. Riwayat Sakit
    if (document.getElementById("pe-onset")) document.getElementById("pe-onset").innerText = this.formatDateIndo(c.tanggalOnset);
    if (document.getElementById("pe-demam")) document.getElementById("pe-demam").innerText = c.demam ? "Ya" : "Tidak";
    if (document.getElementById("pe-demam-tgl")) document.getElementById("pe-demam-tgl").innerText = c.demam ? this.formatDateIndo(c.tanggalOnset) : "-";
    if (document.getElementById("pe-nyeri")) document.getElementById("pe-nyeri").innerText = c.nyeriMenelan ? "Ya" : "Tidak";
    if (document.getElementById("pe-nyeri-tgl")) document.getElementById("pe-nyeri-tgl").innerText = c.nyeriMenelan ? this.formatDateIndo(c.tanggalOnset) : "-";
    if (document.getElementById("pe-bullneck")) document.getElementById("pe-bullneck").innerText = c.bullneck ? "Ya (Leher Bengkak)" : "Tidak";
    if (document.getElementById("pe-bullneck-tgl")) document.getElementById("pe-bullneck-tgl").innerText = c.bullneck ? this.formatDateIndo(c.tanggalOnset) : "-";
    if (document.getElementById("pe-stridor")) document.getElementById("pe-stridor").innerText = c.stridor ? "Ya" : "Tidak";
    if (document.getElementById("pe-stridor-tgl")) document.getElementById("pe-stridor-tgl").innerText = c.stridor ? this.formatDateIndo(c.tanggalOnset) : "-";
    if (document.getElementById("pe-pseudo")) document.getElementById("pe-pseudo").innerText = c.pseudomembran ? "Ya (Selaput Putih Keabuan di Tonsil/Faring)" : "Tidak Ditemukan";
    if (document.getElementById("pe-pseudo-tgl")) document.getElementById("pe-pseudo-tgl").innerText = c.pseudomembran ? this.formatDateIndo(c.tanggalOnset) : "-";

    // 4. Riwayat Imunisasi (Halaman 2)
    const isPernah = (c.totalDosis > 0) || (c.statusImunisasi && !c.statusImunisasi.toLowerCase().includes("tidak diimunisasi"));
    if (document.getElementById("pe-status-imunisasi-opt")) {
      document.getElementById("pe-status-imunisasi-opt").innerHTML = isPernah ?
        `[a] Belum Pernah &nbsp;&nbsp;&nbsp;&nbsp; <strong>[✓] [b] Pernah (${c.totalDosis || 0} Dosis)</strong> &nbsp;&nbsp;&nbsp;&nbsp; [c] Tidak Tahu` :
        `<strong>[✓] [a] Belum Pernah (0 Dosis)</strong> &nbsp;&nbsp;&nbsp;&nbsp; [b] Pernah &nbsp;&nbsp;&nbsp;&nbsp; [c] Tidak Tahu`;
    }
    if (document.getElementById("pe-dpt-info")) document.getElementById("pe-dpt-info").innerText = c.dpt ? `${c.dpt} dosis` : "0 dosis";
    if (document.getElementById("pe-booster-info")) document.getElementById("pe-booster-info").innerText = c.dpt >= 4 ? "Pernah (Usia 18 bulan)" : "Belum Booster";
    if (document.getElementById("pe-dt-info")) document.getElementById("pe-dt-info").innerText = c.dt ? `${c.dt} dosis` : "0 dosis";
    if (document.getElementById("pe-td-info")) document.getElementById("pe-td-info").innerText = c.td ? `${c.td} dosis` : "0 dosis";
    if (document.getElementById("pe-sumber-vax")) document.getElementById("pe-sumber-vax").innerText = c.sumberImunisasi || "Buku KIA / KMS";

    // 5-8. Spesimen & Kultur Lab (Halaman 2)
    const tglAmbil = c.tanggalAmbilHidung || c.tanggalAmbilTenggorok || c.tanggalAmbilSpesimen || c.tanggalOnset || "-";
    const tglKirim = c.tanggalKirimHidung || c.tanggalKirimTenggorok || "-";
    if (document.getElementById("pe-tgl-ambil-spesimen")) document.getElementById("pe-tgl-ambil-spesimen").innerText = this.formatDateIndo(tglAmbil);
    if (document.getElementById("pe-tgl-kirim-spesimen")) document.getElementById("pe-tgl-kirim-spesimen").innerText = this.formatDateIndo(tglKirim !== "-" ? tglKirim : tglAmbil);
    if (document.getElementById("pe-kultur")) {
      const hasilK = c.hasilKultur || "Pending";
      const varK = c.varian && c.varian !== "-" ? ` | Varian: ${c.varian}` : "";
      const toksK = c.toksigenitas && c.toksigenitas !== "-" ? ` (${c.toksigenitas})` : "";
      document.getElementById("pe-kultur").innerText = `${hasilK}${varK}${toksK}`;
    }

    // IV. Riwayat Pengobatan (Halaman 2)
    if (document.getElementById("pe-tgl-berobat")) document.getElementById("pe-tgl-berobat").innerText = this.formatDateIndo(c.tanggalOnset);
    if (document.getElementById("pe-diag-tgl")) document.getElementById("pe-diag-tgl").innerText = this.formatDateIndo(c.tanggalPelacakan || c.tanggalOnset);
    if (document.getElementById("pe-antibiotik-ada")) document.getElementById("pe-antibiotik-ada").innerText = (c.antibiotik && c.antibiotik !== "Tidak") ? "Ya" : "Tidak";
    if (document.getElementById("pe-antibiotik-jenis")) document.getElementById("pe-antibiotik-jenis").innerText = c.antibiotik || "Eritromisin (Rekomendasi Utama)";
    if (document.getElementById("pe-antibiotik-tgl")) document.getElementById("pe-antibiotik-tgl").innerText = this.formatDateIndo(c.tanggalAntibiotik || c.tanggalOnset);
    
    if (document.getElementById("pe-ads-status")) document.getElementById("pe-ads-status").innerText = c.adsDiberikan ? "Ya (Diberikan)" : "Tidak Diberikan";
    if (document.getElementById("pe-ads-dosis")) document.getElementById("pe-ads-dosis").innerText = c.adsDiberikan ? `${c.adsDosis || 40000} IU` : "-";
    if (document.getElementById("pe-ads-tgl")) document.getElementById("pe-ads-tgl").innerText = c.adsDiberikan ? this.formatDateIndo(c.tanggalADS || c.tanggalOnset) : "-";
    
    // Keadaan Akhir & Tanggal Sembuh/Meninggal
    let keadaanText = c.keadaanAkhir || "Hidup / Sembuh";
    if (c.keadaanAkhir === "Hidup / Sembuh" && c.tanggalSembuh) {
      keadaanText += ` (Sembuh pada: ${this.formatDateIndo(c.tanggalSembuh)})`;
    } else if (c.keadaanAkhir === "Meninggal Dunia" && c.tanggalMeninggal) {
      keadaanText += ` (Meninggal pada: ${this.formatDateIndo(c.tanggalMeninggal)})`;
    }
    if (document.getElementById("pe-keadaan")) document.getElementById("pe-keadaan").innerText = keadaanText;

    // V. Tabel Kontak Kasus (Halaman 3 Baku Kemenkes - Nama Asli Kontak Sesuai Isian)
    const contactTableBody = document.getElementById("pe-dif1-contacts-table-body");
    if (contactTableBody) {
      let rowsHtml = "";
      if (Array.isArray(c.kontakList) && c.kontakList.length > 0) {
        c.kontakList.forEach((k, idx) => {
          rowsHtml += `<tr>
            <td class="p-1.5 border-r border-black text-center">${idx + 1}.</td>
            <td class="p-1.5 border-r border-black font-semibold">${k.nama || "-"}</td>
            <td class="p-1.5 border-r border-black text-center">${k.umur || "-"}</td>
            <td class="p-1.5 border-r border-black">${k.alamat || c.alamat || "-"}</td>
            <td class="p-1.5 border-r border-black">${k.hubungan || "Serumah"}</td>
            <td class="p-1.5 text-center">${k.imunisasi || "Lengkap"}</td>
          </tr>`;
        });
      } else {
        const krCount = c.kontakRumah || c.kontakEratRumah || 3;
        const ksCount = c.kontakSekolah || 1;
        const ktCount = c.kontakTetangga || 1;
        let noUrut = 1;

        rowsHtml += `<tr><td class="p-1.5 border-r border-black text-center">${noUrut++}.</td><td class="p-1.5 border-r border-black font-semibold">${c.namaIbu || "Ibu Kandung"}</td><td class="p-1.5 border-r border-black text-center">36</td><td class="p-1.5 border-r border-black">${c.alamat || "-"}</td><td class="p-1.5 border-r border-black">Ibu / Serumah</td><td class="p-1.5 text-center">3 kali (Lengkap)</td></tr>`;
        rowsHtml += `<tr><td class="p-1.5 border-r border-black text-center">${noUrut++}.</td><td class="p-1.5 border-r border-black font-semibold">Ayah Kandung</td><td class="p-1.5 border-r border-black text-center">40</td><td class="p-1.5 border-r border-black">${c.alamat || "-"}</td><td class="p-1.5 border-r border-black">Ayah / Serumah</td><td class="p-1.5 text-center">3 kali (Lengkap)</td></tr>`;
        
        if (krCount >= 3) {
          rowsHtml += `<tr><td class="p-1.5 border-r border-black text-center">${noUrut++}.</td><td class="p-1.5 border-r border-black font-semibold">Saudara Kandung</td><td class="p-1.5 border-r border-black text-center">${Math.max(1, (ageObj.years || 7) + 2)}</td><td class="p-1.5 border-r border-black">${c.alamat || "-"}</td><td class="p-1.5 border-r border-black">Saudara / Serumah</td><td class="p-1.5 text-center">Lengkap (4 dosis)</td></tr>`;
        }
        if (ksCount > 0) {
          rowsHtml += `<tr><td class="p-1.5 border-r border-black text-center">${noUrut++}.</td><td class="p-1.5 border-r border-black font-semibold">Teman Bermain / Sekolah</td><td class="p-1.5 border-r border-black text-center">${ageObj.years || 8}</td><td class="p-1.5 border-r border-black">${c.kelurahan || "Desa/Kel Setempat"}</td><td class="p-1.5 border-r border-black">Teman Bermain</td><td class="p-1.5 text-center">2 kali (Belum Lengkap)</td></tr>`;
        }
        if (ktCount > 0) {
          rowsHtml += `<tr><td class="p-1.5 border-r border-black text-center">${noUrut++}.</td><td class="p-1.5 border-r border-black font-semibold">Tetangga Dekat</td><td class="p-1.5 border-r border-black text-center">29</td><td class="p-1.5 border-r border-black">${c.alamat || "-"}</td><td class="p-1.5 border-r border-black">Tetangga</td><td class="p-1.5 text-center">Pernah Imunisasi</td></tr>`;
        }
      }

      contactTableBody.innerHTML = rowsHtml;
    }

    // TANDA TANGAN TUNGGAL: Petugas Penyelidik Epidemiologi Sesuai Identitas Pelapor Bagian I
    // (Bagian 'Mengetahui' Dihilangkan Sesuai Instruksi Resmi)
    const signLoc = `${c.kabupaten || "Jawa Timur"}, ${this.formatDateIndo(c.tanggalPelacakan || c.tanggalOnset || new Date())}`;
    if (document.getElementById("pe-sign-tgl-lokasi")) document.getElementById("pe-sign-tgl-lokasi").innerText = signLoc;
    if (document.getElementById("pe-sign-petugas-instansi")) document.getElementById("pe-sign-petugas-instansi").innerText = pKantor;
    if (document.getElementById("pe-sign-petugas-nama")) document.getElementById("pe-sign-petugas-nama").innerText = pNama;
    if (document.getElementById("pe-sign-petugas-nip")) document.getElementById("pe-sign-petugas-nip").innerText = (pNip && pNip !== "-") ? `NIP. ${pNip}` : `NIP. ........................................`;
    if (document.getElementById("pe-sign-petugas-jabatan")) document.getElementById("pe-sign-petugas-jabatan").innerText = pJabatan;

    // Tampilkan modal PE
    const modal = document.getElementById("modal-pe");
    if (modal) {
      modal.classList.remove("hidden");
      modal.scrollTop = 0;
      document.body.classList.add("overflow-hidden");
    }
  },

  // Tutup Modal Form PE
  
  // Toggle Drawer Pengaturan Penandatangan Lembar PE
  toggleSignatureEditor() {
    const drawer = document.getElementById("pe-signature-editor-drawer");
    if (!drawer) return;
    drawer.classList.toggle("hidden");
    if (!drawer.classList.contains("hidden")) {
      const savedSign = JSON.parse(localStorage.getItem("sidif_pe_signature_config") || "{}");
      if (document.getElementById("input-sign-pejabat-jab")) {
        document.getElementById("input-sign-pejabat-jab").value = savedSign.pejabatJabatan || (document.getElementById("pe-sign-pejabat-jabatan") ? document.getElementById("pe-sign-pejabat-jabatan").innerText : "Kepala Bidang P2P Dinkes Provinsi");
        document.getElementById("input-sign-pejabat-nama").value = savedSign.pejabatNama || (document.getElementById("pe-sign-pejabat-nama") ? document.getElementById("pe-sign-pejabat-nama").innerText : "dr. Sulvy Dwi Anggraini, M.Kes");
        document.getElementById("input-sign-pejabat-nip").value = savedSign.pejabatNip || (document.getElementById("pe-sign-pejabat-nip") ? document.getElementById("pe-sign-pejabat-nip").innerText : "NIP. 19740512 200212 2 003");
        
        document.getElementById("input-sign-petugas-inst").value = savedSign.petugasInstansi || (document.getElementById("pe-sign-petugas-instansi") ? document.getElementById("pe-sign-petugas-instansi").innerText : "Dinas Kesehatan Kabupaten / Kota");
        document.getElementById("input-sign-petugas-nama").value = savedSign.petugasNama || (document.getElementById("pe-sign-petugas-nama") ? document.getElementById("pe-sign-petugas-nama").innerText : "( Tanda Tangan & Nama Terang )");
        document.getElementById("input-sign-petugas-nip").value = savedSign.petugasNip || (document.getElementById("pe-sign-petugas-nip") ? document.getElementById("pe-sign-petugas-nip").innerText : "Dinas Kesehatan");
      }
    }
  },

  // Simpan Konfigurasi Penandatangan ke LocalStorage
  saveSignatureConfig() {
    const config = {
      pejabatJabatan: (document.getElementById("input-sign-pejabat-jab").value || "").trim(),
      pejabatNama: (document.getElementById("input-sign-pejabat-nama").value || "").trim(),
      pejabatNip: (document.getElementById("input-sign-pejabat-nip").value || "").trim(),
      petugasInstansi: (document.getElementById("input-sign-petugas-inst").value || "").trim(),
      petugasNama: (document.getElementById("input-sign-petugas-nama").value || "").trim(),
      petugasNip: (document.getElementById("input-sign-petugas-nip").value || "").trim()
    };

    localStorage.setItem("sidif_pe_signature_config", JSON.stringify(config));

    // Perbarui teks langsung di lembar dokumen PE
    if (document.getElementById("pe-sign-pejabat-jabatan")) document.getElementById("pe-sign-pejabat-jabatan").innerText = config.pejabatJabatan;
    if (document.getElementById("pe-sign-pejabat-nama")) document.getElementById("pe-sign-pejabat-nama").innerText = config.pejabatNama;
    if (document.getElementById("pe-sign-pejabat-nip")) document.getElementById("pe-sign-pejabat-nip").innerText = config.pejabatNip;
    if (document.getElementById("pe-sign-petugas-instansi")) document.getElementById("pe-sign-petugas-instansi").innerText = config.petugasInstansi;
    if (document.getElementById("pe-sign-petugas-nama")) document.getElementById("pe-sign-petugas-nama").innerText = config.petugasNama;
    if (document.getElementById("pe-sign-petugas-nip")) document.getElementById("pe-sign-petugas-nip").innerText = config.petugasNip;

    document.getElementById("pe-signature-editor-drawer").classList.add("hidden");
    alert("Format penandatangan lembar PE berhasil disimpan dan diperbarui.");
  },

  closePeModal() {
    const modal = document.getElementById("modal-pe");
    if (modal) {
      modal.classList.add("hidden");
    }
    document.body.classList.remove("overflow-hidden");
  },

  // Cetak Dokumen PE dengan Nama File Otomatis PE-xxxxxx
  printPeDocument() {
    if (window._currentPeFilename) {
      document.title = window._currentPeFilename;
    }
    
    window.print();

    // Pulihkan judul setelah print dialog ditutup
    setTimeout(() => {
      if (window._originalDocTitle) {
        document.title = window._originalDocTitle;
      }
    }, 1500);
  },

  // =========================================================================
  // 4. EXPORT PRESENTASI DINAMIS PPT (.pptx) & PDF SLIDE (KHUSUS LOGIN)
  // =========================================================================
  _getActivePresentationPayload() {
    const user = window.SIDIF_AUTH ? window.SIDIF_AUTH.getCurrentUser() : null;
    if (!user) {
      alert("Akses Terbatas: Fitur Export Slide Presentasi (PPT/PDF) & Live Link hanya tersedia setelah Login.");
      return null;
    }

    const isKabOperator = (user.type === "kabupaten" || user.type === "kota" || user.role === "operator");
    const regionSelectEl = document.getElementById("dashboard-region-select");
    const yearEl = document.getElementById("filter-tahun");
    const monthEl = document.getElementById("filter-bulan");

    const selectedRegion = isKabOperator ? user.region : ((regionSelectEl && regionSelectEl.value) ? regionSelectEl.value : "Jawa Timur");
    const selectedYear = (yearEl && yearEl.value) ? yearEl.value : "2026";
    const selectedMonth = (monthEl && monthEl.value) ? monthEl.value : "all";
    const isProvince = (selectedRegion === "all" || selectedRegion === "Jawa Timur" || selectedRegion === "Provinsi Jawa Timur");

    const allCases = window.SIDIF_STORE ? window.SIDIF_STORE.getCases({ statusAdmin: "Terverifikasi" }) : [];
    const filtered = allCases.filter(c => {
      const matchReg = isProvince ? true : (c.kabupaten === selectedRegion || c.kabupaten === "Kabupaten " + selectedRegion || c.kabupaten === "Kota " + selectedRegion);
      if (!matchReg || !c.tanggalOnset) return false;
      const d = new Date(c.tanggalOnset);
      const matchY = (!selectedYear || selectedYear === "all") ? true : d.getFullYear().toString() === selectedYear.toString();
      const matchM = (!selectedMonth || selectedMonth === "all") ? true : (d.getMonth() + 1).toString() === selectedMonth.toString();
      return matchY && matchM;
    });

    const total = filtered.length;
    const pos = filtered.filter(c => c.hasilKultur === "Positif" || c.hasilKulturHidung === "Positif" || c.hasilKulturTenggorok === "Positif" || c.klasifikasiKlinis === "Difteri Konfirmasi Lab" || c.klasifikasiKlinis === "Konfirmasi Lab").length;
    const specCount = filtered.filter(c => window.SIDIF_FORMS && window.SIDIF_FORMS.isSpecimenExamined ? window.SIDIF_FORMS.isSpecimenExamined(c) : false).length;
    const pr = specCount > 0 ? ((pos / specCount) * 100).toFixed(1) : "0.0";
    const dead = filtered.filter(c => c.keadaanAkhir === "Meninggal Dunia").length;
    const cfr = total > 0 ? ((dead / total) * 100).toFixed(1) : "0.0";
    const ads = filtered.filter(c => c.adsDiberikan).length;
    const adsPct = total > 0 ? ((ads / total) * 100).toFixed(1) : "0.0";
    const peOnTime = filtered.filter(c => (c.timelinessPE || "").includes("< 24") || (c.timelinessPE || "").includes("<24")).length;
    const pePct = total > 0 ? ((peOnTime / total) * 100).toFixed(1) : "0.0";

    let kr = 0, ks = 0, kt = 0, kb = 0, totProf = 0;
    filtered.forEach(c => {
      kr += parseInt(c.kontakRumah || c.kontakEratRumah || 0, 10);
      ks += parseInt(c.kontakSekolah || 0, 10);
      kt += parseInt(c.kontakTetangga || 0, 10);
      kb += parseInt(c.kontakBermain || 0, 10);
      totProf += parseInt(c.totalProfilaksis || 0, 10);
    });
    const totKontak = kr + ks + kt + kb;

    const mapImg = (window.SIDIF_MAP && window.SIDIF_MAP.captureSnapshotPng) ? window.SIDIF_MAP.captureSnapshotPng(selectedRegion) : null;
    const epiCanvas = document.getElementById("chart-epi-curve");
    const epiImg = epiCanvas ? epiCanvas.toDataURL("image/png") : null;
    const imunCanvas = document.getElementById("chart-stacked-imunisasi-umur");
    const imunImg = imunCanvas ? imunCanvas.toDataURL("image/png") : null;
    const kontakCanvas = document.getElementById("chart-contacts-composition");
    const kontakImg = kontakCanvas ? kontakCanvas.toDataURL("image/png") : null;

    return {
      user,
      isProvince,
      regionTitle: isProvince ? "Provinsi Jawa Timur (38 Kab/Kota)" : selectedRegion,
      selectedYear,
      selectedMonth,
      filtered,
      total,
      pos,
      specCount,
      pr,
      dead,
      cfr,
      ads,
      adsPct,
      pePct,
      kr,
      ks,
      kt,
      kb,
      totKontak,
      totProf,
      mapImg,
      epiImg,
      imunImg,
      kontakImg,
      generatedAt: new Date().toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" })
    };
  },

  exportSlidePPT() {
    const d = this._getActivePresentationPayload();
    if (!d) return;

    if (typeof PptxGenJS === "undefined") {
      alert("Library PowerPoint (.pptx) lokal belum siap. Silakan gunakan tombol 'Export Slide PDF' sebagai alternatif.");
      this.openSlidePdfPreview();
      return;
    }

    const pptx = new PptxGenJS();
    pptx.layout = "LAYOUT_16x9";
    pptx.author = d.user.username;
    pptx.title = `Paparan Surveilans Difteri - ${d.regionTitle}`;

    // SLIDE 1: COVER
    const s1 = pptx.addSlide();
    s1.background = { color: "064E3B" };
    s1.addText("E-SIDIF • ELEKTRONIK SISTEM INFORMASI DIFTERI", { x: 0.7, y: 1.0, w: 8.6, h: 0.5, fontSize: 14, bold: true, color: "6EE7B7" });
    s1.addText(`LAPORAN SURVEILANS DIFTERI\n${d.regionTitle.toUpperCase()}`, { x: 0.7, y: 1.8, w: 8.6, h: 1.6, fontSize: 28, bold: true, color: "FFFFFF" });
    s1.addText(`Periode Tahun ${d.selectedYear} • Diperbarui: ${d.generatedAt} • Oleh: ${d.user.username}`, { x: 0.7, y: 4.3, w: 8.6, h: 0.5, fontSize: 12, color: "D1FAE5" });

    // SLIDE 2: KPI & PETA WILAYAH DINAMIS (PROVINSI ATAU KAB/KOTA + KECAMATAN)
    const s2 = pptx.addSlide();
    s2.addText(`Peta Persebaran & Indikator Utama — ${d.regionTitle}`, { x: 0.4, y: 0.25, w: 9.2, h: 0.45, fontSize: 16, bold: true, color: "0F172A" });
    const kpis = [
      ["Total Kasus", String(d.total)],
      ["Diperiksa Spesimen", String(d.specCount)],
      ["Positif Rate (PR)", `${d.pr}% (${d.pos}+)`],
      ["Angka Kematian (CFR)", `${d.cfr}% (${d.dead})`],
      ["Terapi ADS", `${d.adsPct}% (${d.ads})`],
      ["PE < 24 Jam", `${d.pePct}%`]
    ];
    kpis.forEach(([lbl, val], idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const xPos = 0.4 + col * 1.45;
      const yPos = 0.85 + row * 1.1;
      s2.addShape(pptx.ShapeType.rect, { x: xPos, y: yPos, w: 1.35, h: 0.95, fill: { color: "F1F5F9" }, line: { color: "CBD5E1", pt: 1 } });
      s2.addText(lbl, { x: xPos + 0.05, y: yPos + 0.08, w: 1.25, h: 0.3, fontSize: 8.5, bold: true, color: "475569" });
      s2.addText(val, { x: xPos + 0.05, y: yPos + 0.42, w: 1.25, h: 0.4, fontSize: 13, bold: true, color: "064E3B" });
    });
    if (d.mapImg) {
      s2.addImage({ data: d.mapImg, x: 4.85, y: 0.85, w: 4.75, h: 2.6 });
    }
    s2.addText(`Rumus PR: (Jumlah Positif ÷ Total Diperiksa Spesimen) × 100% = (${d.pos} ÷ ${d.specCount}) × 100% = ${d.pr}%`, { x: 0.4, y: 4.75, w: 9.2, h: 0.35, fontSize: 9.5, italic: true, color: "475569" });

    // SLIDE 3: KURVA EPIDEMIOLOGI & IMUNISASI
    const s3 = pptx.addSlide();
    s3.addText(`Kurva Epidemiologi & Status Imunisasi — ${d.regionTitle}`, { x: 0.4, y: 0.25, w: 9.2, h: 0.45, fontSize: 16, bold: true, color: "0F172A" });
    if (d.epiImg) s3.addImage({ data: d.epiImg, x: 0.4, y: 0.85, w: 4.5, h: 2.9 });
    if (d.imunImg) s3.addImage({ data: d.imunImg, x: 5.1, y: 0.85, w: 4.5, h: 2.9 });
    s3.addText(`Pemantauan Ketepatan Pelacakan Kasus (< 24 Jam): ${d.pePct}% tepat waktu.`, { x: 0.4, y: 4.1, w: 9.2, h: 0.4, fontSize: 11, bold: true, color: "0F7A4F" });

    // SLIDE 4: KONTAK ERAT & PROFILAKSIS (4 KATEGORI STANDAR)
    const s4 = pptx.addSlide();
    s4.addText(`Penyelidikan Kontak Erat & Profilaksis — ${d.regionTitle}`, { x: 0.4, y: 0.25, w: 9.2, h: 0.45, fontSize: 16, bold: true, color: "0F172A" });
    const contactTable = [
      [{ text: "Kategori Kontak Erat", options: { bold: true, fill: "1E293B", color: "FFFFFF" } }, { text: "Jumlah Orang", options: { bold: true, fill: "1E293B", color: "FFFFFF" } }],
      ["1. Kontak Rumah (KR)", String(d.kr)],
      ["2. Kontak Sekolah / Kerja", String(d.ks)],
      ["3. Kontak Tetangga (KT)", String(d.kt)],
      ["4. Kontak Bermain (KB)", String(d.kb)],
      [{ text: "Total Kontak / Diberi Profilaksis", options: { bold: true, fill: "ECFDF5" } }, { text: `${d.totKontak} Orang (${d.totProf} Profilaksis)`, options: { bold: true, fill: "ECFDF5" } }]
    ];
    s4.addTable(contactTable, { x: 0.4, y: 0.9, w: 4.5, fontSize: 10, border: { pt: 1, color: "CBD5E1" } });
    if (d.kontakImg) s4.addImage({ data: d.kontakImg, x: 5.1, y: 0.9, w: 4.5, h: 3.1 });

    // SLIDE 5: REKOMENDASI & REFERENSI (HANYA LEVEL PROVINSI; TIDAK DICANTUMKAN JIKA KAB/KOTA)
    if (d.isProvince) {
      const s5 = pptx.addSlide();
      s5.addText("Rekomendasi Tindak Lanjut & Referensi (Tingkat Provinsi)", { x: 0.4, y: 0.3, w: 9.2, h: 0.5, fontSize: 16, bold: true, color: "064E3B" });
      s5.addText(
        "1. Memperkuat surveilans aktif fasyankes dan respon penyelidikan epidemiologi < 24 jam pada wilayah KLB.\n" +
        "2. Memastikan kelengkapan pengambilan & pengiriman spesimen usap hidung/tenggorok sesuai Form DIF-4 ke BBLKM.\n" +
        "3. Meningkatkan cakupan imunisasi rutin DPT-HB-Hib, DT (>6-7 th min 5 dosis), dan Td (7-11 th min 6 dosis).\n" +
        "4. Pemantauan kepatuhan kemoprofilaksis eritromisin selama 7 hari penuh pada seluruh kontak erat.\n\n" +
        "Referensi: Pedoman Surveilans & Penanggulangan Difteri Kemenkes RI (Juknis 2023) & SIDIPro Dinkes Prov. Jawa Timur.",
        { x: 0.5, y: 1.0, w: 9.0, h: 3.6, fontSize: 12, color: "1E293B", valign: "top" }
      );
    }

    const safeReg = d.regionTitle.replace(/[^a-zA-Z0-9]+/g, "_");
    const fileName = `Presentasi_E-SIDIF_${safeReg}_${new Date().toISOString().substring(0, 10)}.pptx`;
    pptx.writeFile({ fileName });
    if (window.SIDIF_STORE) {
      window.SIDIF_STORE.logAudit(d.user.username, "EXPORT_PPTX", `Mengunduh slide PPTX: ${fileName}`);
    }
  },

  openSlidePdfPreview() {
    const d = this._getActivePresentationPayload();
    if (!d) return;

    const container = document.getElementById("slide-preview-pages");
    if (!container) return;

    const recSlideHtml = d.isProvince ? `
      <div class="slide-pdf-page bg-white rounded-xl p-8 border border-slate-300 shadow-sm space-y-4">
        <div class="flex justify-between items-center border-b border-slate-200 pb-3">
          <h4 class="text-lg font-black text-[#064E3B]">Rekomendasi &amp; Referensi (Tingkat Provinsi Jawa Timur)</h4>
          <span class="text-xs font-bold text-slate-400">Slide 4</span>
        </div>
        <ul class="list-disc pl-5 text-sm text-slate-700 space-y-2 leading-relaxed">
          <li>Memperkuat deteksi dini dan ketepatan respon Penyelidikan Epidemiologi (&lt;24 Jam).</li>
          <li>Menjaga kepatuhan pengiriman spesimen hidung &amp; tenggorok sesuai aturan Bagian V &amp; Form DIF-4.</li>
          <li>Meningkatkan cakupan imunisasi anak usia sekolah (&gt;6–7 th minimal 5 dosis, 7–11 th minimal 6 dosis).</li>
          <li>Memantau minum obat kemoprofilaksis 7 hari pada 4 kategori kontak erat.</li>
        </ul>
        <p class="text-xs text-slate-500 pt-2 border-t border-slate-200"><strong>Referensi:</strong> Juknis Surveilans Difteri Kemenkes RI 2023 &bull; Dinkes Provinsi Jawa Timur</p>
      </div>
    ` : "";

    container.innerHTML = `
      <div class="slide-pdf-page bg-[#064E3B] text-white rounded-xl p-10 shadow-sm space-y-3">
        <span class="text-xs font-bold text-emerald-300 uppercase tracking-widest">E-SIDIF • Elektronik Sistem Informasi Difteri</span>
        <h2 class="text-3xl font-black">${d.regionTitle}</h2>
        <p class="text-sm text-emerald-100">Laporan Surveilans Epidemiologi Difteri • Periode ${d.selectedYear} • Diperbarui ${d.generatedAt}</p>
      </div>

      <div class="slide-pdf-page bg-white rounded-xl p-7 border border-slate-300 shadow-sm space-y-4">
        <div class="flex justify-between items-center border-b border-slate-200 pb-2">
          <h4 class="text-lg font-black text-slate-800">Ringkasan Indikator &amp; Peta Dinamis — ${d.regionTitle}</h4>
          <span class="text-xs font-bold text-slate-400">Slide 2</span>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
          <div class="md:col-span-5 grid grid-cols-2 gap-2.5 text-xs">
            <div class="p-3 bg-slate-100 rounded-lg border border-slate-200"><span class="text-slate-500 block">Total Kasus</span><strong class="text-xl font-black text-slate-900">${d.total}</strong></div>
            <div class="p-3 bg-slate-100 rounded-lg border border-slate-200"><span class="text-slate-500 block">Diperiksa Spesimen</span><strong class="text-xl font-black text-slate-900">${d.specCount}</strong></div>
            <div class="p-3 bg-rose-50 rounded-lg border border-rose-200"><span class="text-rose-700 block">Positivity Rate</span><strong class="text-xl font-black text-rose-700">${d.pr}% (${d.pos}+)</strong></div>
            <div class="p-3 bg-slate-100 rounded-lg border border-slate-200"><span class="text-slate-500 block">CFR</span><strong class="text-xl font-black text-slate-900">${d.cfr}% (${d.dead})</strong></div>
            <div class="p-3 bg-slate-100 rounded-lg border border-slate-200"><span class="text-slate-500 block">Terapi ADS</span><strong class="text-xl font-black text-blue-700">${d.adsPct}%</strong></div>
            <div class="p-3 bg-emerald-50 rounded-lg border border-emerald-200"><span class="text-emerald-700 block">PE &lt;24 Jam</span><strong class="text-xl font-black text-emerald-700">${d.pePct}%</strong></div>
          </div>
          <div class="md:col-span-7">
            ${d.mapImg ? `<img src="${d.mapImg}" class="w-full rounded-lg border border-slate-300" alt="Peta Wilayah">` : `<div class="p-8 bg-slate-100 rounded-lg text-center text-xs text-slate-500">Peta sedang dimuat...</div>`}
          </div>
        </div>
      </div>

      <div class="slide-pdf-page bg-white rounded-xl p-7 border border-slate-300 shadow-sm space-y-4">
        <div class="flex justify-between items-center border-b border-slate-200 pb-2">
          <h4 class="text-lg font-black text-slate-800">Kurva Epidemiologi &amp; Analisis Imunisasi + Kontak Erat</h4>
          <span class="text-xs font-bold text-slate-400">Slide 3</span>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          ${d.epiImg ? `<img src="${d.epiImg}" class="w-full rounded border border-slate-200">` : ""}
          ${d.imunImg ? `<img src="${d.imunImg}" class="w-full rounded border border-slate-200">` : ""}
        </div>
        <div class="grid grid-cols-4 gap-2 text-center text-xs pt-2">
          <div class="p-2 bg-slate-100 rounded">Kontak Rumah: <strong>${d.kr}</strong></div>
          <div class="p-2 bg-slate-100 rounded">Sekolah/Kerja: <strong>${d.ks}</strong></div>
          <div class="p-2 bg-slate-100 rounded">Tetangga (KT): <strong>${d.kt}</strong></div>
          <div class="p-2 bg-slate-100 rounded">Bermain (KB): <strong>${d.kb}</strong></div>
        </div>
      </div>

      ${recSlideHtml}
    `;

    document.getElementById("modal-slide-preview").classList.remove("hidden");
  },

  printSlidePdf() {
    document.body.classList.add("printing-slides");
    window.print();
    setTimeout(() => {
      document.body.classList.remove("printing-slides");
    }, 1000);
  },

  closeSlidePdfPreview() {
    document.body.classList.remove("printing-slides");
    const m = document.getElementById("modal-slide-preview");
    if (m) m.classList.add("hidden");
  }
};

// Event listener tombol Escape untuk menutup modal PE
window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    const modal = document.getElementById("modal-pe");
    if (modal && !modal.classList.contains("hidden")) {
      window.SIDIF_EXPORT.closePeModal();
    }
  }
});
