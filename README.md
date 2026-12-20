# Paxcel

**Excel'in gücü, daha sade bir arayüzle.** Paxcel, Windows'a kurulan bir masaüstü hesap tablosu uygulamasıdır; istenirse kurulum yapmadan tarayıcıda da çalışır. Excel dosyalarını açar, kendi `.paxcel` biçiminde kaydeder, istenirse yeniden `.xlsx` olarak dışa aktarır. Formülleri Türkçe açıklar, hataların nedenini söyler, zor işleri sihirbazlarla birkaç tıka indirir.

![Aylık bütçe şablonu, akıllı panelde formül açıklaması](docs/ekran-butce.jpg)

> *English summary:* Paxcel is a desktop spreadsheet for Windows (also runs in the browser) that opens Excel files, saves to its own `.paxcel` format and exports back to `.xlsx`. It explains formulas in plain language, tells you why an error happened, and turns the hard parts of Excel (lookups, pivot tables, conditional sums, cleaning data) into guided wizards. Turkish UI; formulas work with both Turkish and English function names.

---

## Neden Paxcel?

Excel kullanıcılarının en çok şikâyet ettiği konular üzerine tasarlandı:

| Excel'de zor olan | Paxcel'de |
|---|---|
| `#YOK`, `#DEĞER!`, `#BAŞV!` hatalarının ne anlama geldiğini çözmek | Hücreyi seçince **neden** olduğu ve **nasıl düzeltileceği** Türkçe yazılır |
| Başkasının yazdığı uzun formülü anlamak | Akıllı panel formülü cümleye çevirir ve **adım adım** hesaplar |
| DÜŞEYARA / ETOPLA / EĞERSAY sözdizimi | **Formül sihirbazı**: "Koşula göre topla" seçip alanları doldurun, formül hazır |
| Özet tablo (pivot) kurmak | Seçili veriyi algılayıp **akıllı varsayılanlarla, canlı önizlemeli** sihirbaz |
| Menülerde komut aramak | **Ctrl+K** ile her komutu adıyla bulun ("özet", "yinelenen", "dondur"…) |
| Sayı gibi görünen metinler, fazla boşluklar | Panel uyarır, tek tıkla düzeltir |
| Bir hücreyi hangi formüllerin kullandığını bulmak | "Bu hücreyi kullananlar" listesi, tıklayınca gider |
| Türkçe/İngilizce fonksiyon adı karmaşası | İkisi de çalışır: `=TOPLA(...)` = `=SUM(...)`, `;` ve `,` ayırıcıları |

## Özellikler

**Tablo ve formüller**
- 150'den fazla fonksiyon: matematik, istatistik, koşullu (ETOPLA, ÇOKETOPLA, EĞERSAY…), arama (DÜŞEYARA, ÇAPRAZARA, İNDİS/KAÇINCI), metin, tarih (ETARİHLİ, TAMİŞGÜNÜ…), finans, mantık
- Dinamik dizi fonksiyonları: `FILTER`, `SORT`, `UNIQUE`, `SEQUENCE`
- Sayfalar arası başvurular, adlandırılmış aralıklar, mutlak/göreli başvuru (F4)
- Otomatik tamamlama ve argüman ipucu, parantezleri otomatik kapatma
- Akıllı seri doldurma: 1, 2, 3… · Ocak, Şubat… · Ürün 1, Ürün 2… · tarihler

**Biçim ve görünüm**
- Yazı tipi, renkler, kenarlıklar, hizalama, metni kaydır, birleştir
- Sayı biçimleri (₺, %, tarih, özel biçim) ve biçim boyacısı
- Koşullu biçimlendirme: renk skalası, veri çubuğu, en yüksek 10, yinelenenler…
- Tablo olarak biçimlendir, satır/sütun dondurma, gizleme, otomatik genişlik
- Açık ve koyu tema; koyu temada dolgulu hücrelerde okunur yazı rengi

**Veri araçları**
- Sıralama (çok anahtarlı), filtre (değer ve koşul), bul/değiştir
- Yinelenenleri kaldır, boş satırları sil, boşlukları kırp, metni sayıya çevir, sütunu böl, boşları yukarıdan doldur
- Veri doğrulama (liste, sayı aralığı) ve hücre notları
- Özet tablolar, kaynak değişince tek tıkla yenilenir
- Grafikler: sütun, çubuk, çizgi, alan, pasta, halka, dağılım; sürükle, boyutlandır, PNG indir

**Dosyalar**
- **Açar:** `.paxcel`, `.xlsx`, `.xls`, `.ods`, `.csv`
- **Kaydeder:** `.paxcel` (varsayılan)
- **Dışa aktarır:** `.xlsx` (formüller, biçimler, birleştirmeler, sütun genişlikleri korunur), `.csv`, yazdır/PDF
- Otomatik yedek: uygulama beklenmedik şekilde kapansa bile son çalışma geri yüklenebilir
- Windows masaüstü uygulaması: `.paxcel` dosyaları çift tıkla açılır, internet gerektirmez (web sürümü PWA olarak da kurulabilir)

**Hazır şablonlar:** aylık bütçe, stok takibi, not çizelgesi, satış raporu.

<p>
  <img src="docs/ekran-sihirbaz.jpg" alt="Formül sihirbazı" width="49%">
  <img src="docs/ekran-karanlik.jpg" alt="Koyu tema, grafik ve formül açıklaması" width="49%">
</p>

## İndir ve kur (Windows)

1. [Releases](https://github.com/bugrahantasgoz/paxcel/releases) sayfasından en son `Paxcel-Kurulum-x.y.z.exe` dosyasını indirin.
2. Çalıştırıp kurulum sihirbazını izleyin. Masaüstüne ve Başlat menüsüne **Paxcel** kısayolu eklenir.
3. Artık `.paxcel` dosyaları çift tıklayınca Paxcel'de açılır. Excel dosyalarında (`.xlsx`, `.xls`, `.ods`, `.csv`) varsayılan programınız değişmez; Paxcel sağ tık → **Birlikte aç** listesinde yer alır.

Masaüstü uygulamasında Windows'un kendi Aç/Kaydet pencereleri kullanılır, kaydedilmemiş değişiklik varken kapatınca "Kaydet / Kaydetme / İptal" sorulur, uygulama açıkken başka bir dosyaya çift tıklanırsa yeni pencerede açılır. İnternet bağlantısı gerekmez.

> Kurulum dosyası kod imzalı olmadığından tarayıcı indirirken, Windows SmartScreen de ilk açılışta uyarı gösterebilir. Edge'de indirilen dosyanın **⋯ → Sakla → Yine de sakla**, açılışta **Ek bilgi → Yine de çalıştır** seçeneklerini kullanın. Store sürümü yayınlandığında bu uyarılar çıkmaz.

### Masaüstü uygulamasını kaynaktan derleme

[Node.js](https://nodejs.org/) gerekir.

```powershell
npm install
```

```powershell
npm start
```

```powershell
npm run dist
```

`npm start` uygulamayı geliştirme modunda açar; `npm run dist` kurulum dosyasını `dist/` klasörüne üretir. Depoya `v1.0.0` gibi bir etiket gönderildiğinde GitHub Actions kurulum dosyasını otomatik derleyip Releases sayfasına ekler.

### Microsoft Store'da yayınlama

Store'dan kurulan uygulamayı Microsoft imzalar. Bu yüzden indirirken ya da açarken "güvenilmeyen uygulama" uyarısı çıkmaz, güncellemeler de otomatik gelir.

1. [Microsoft Store geliştirici hesabı](https://storedeveloper.microsoft.com/) açın (bireysel hesap).
2. Partner Center'da **Uygulamalar ve oyunlar → Yeni ürün → MSIX veya PWA uygulaması** seçeneğiyle **Paxcel** adını ayırın.
3. Uygulamanın **Ürün yönetimi → Ürün kimliği** sayfasındaki üç değeri `package.json` içindeki `build.appx` bölümüne yazın:

   | Partner Center | `package.json` |
   |---|---|
   | `Package/Identity/Name` | `identityName` |
   | `Package/Identity/Publisher` (`CN=...` ile başlar) | `publisher` |
   | `Package/Properties/PublisherDisplayName` | `publisherDisplayName` |

4. Store paketini derleyin. Paket `dist/Paxcel-Store-x.y.z.appx` olarak oluşur. Bunun yerine bir sürüm etiketi gönderdiğinizde GitHub Actions çalıştırmasının **Artifacts** bölümündeki `Paxcel-Store` dosyasını da kullanabilirsiniz.

   ```powershell
   npm run dist:store
   ```

5. Yeni bir gönderim oluşturun ve **Paketler** adımında `.appx` dosyasını yükleyin. Ekran görüntüleri için `docs/` klasöründeki görselleri kullanabilirsiniz.
6. Store `runFullTrust` yetkisi için gerekçe isterse şunu yazabilirsiniz: *"Paxcel, Electron ile yazılmış bir masaüstü uygulamasıdır; kullanıcının seçtiği dosyaları açıp kaydetmek için tam masaüstü erişimi gerekir."*

Paket imzasızdır; Store onaydan sonra kendisi imzalar. Bu yüzden `.appx` dosyası çift tıklanarak doğrudan kurulamaz, yalnızca Partner Center'a yüklenir.

## Tarayıcıda çalıştırma

Web sürümünün derleme adımı yoktur; düz HTML, CSS ve JavaScript'tir. Herhangi bir statik sunucu yeterli:

```powershell
npx serve .
```

ya da

```powershell
python -m http.server 8080
```

Ardından tarayıcıda `http://localhost:8080` adresini açın. (`index.html` dosyasını doğrudan çift tıklayarak da açabilirsiniz; bu durumda çevrimdışı mod ve "uygulama olarak kur" çalışmaz.)

### GitHub Pages ile yayınlama

1. Depoda **Settings → Pages** bölümüne gidin.
2. **Source** olarak `Deploy from a branch`, dal olarak `main` ve klasör olarak `/ (root)` seçin.
3. Birkaç dakika sonra uygulama `https://<kullanıcı-adı>.github.io/paxcel/` adresinde yayında olur.

## `.paxcel` dosya biçimi

`.paxcel`, gzip ile sıkıştırılmış bir JSON belgesidir. Excel'in taşıyamadığı her şeyi (grafikler, özet tablo tanımları, koşullu biçimler, doğrulama kuralları, notlar) eksiksiz saklar. `.xlsx` olarak dışa aktarırken Excel'de karşılığı olmayan öğeler için uyarı gösterilir.

```jsonc
{
  "format": "paxcel",
  "version": 1,
  "app": "Paxcel",
  "saved": "2026-12-20T09:30:00.000Z",
  "workbook": {
    "props": { "title": "Aylık bütçe" },
    "names": { "Gelirler": "Bütçe!$D$4:$D$5" },
    "active": 0,
    "sheets": [
      {
        "name": "Bütçe",
        "cells": [
          { "k": [3, 4], "f": "EĞER(B4=\"Gelir\";D4-C4;C4-D4)", "st": { "nf": "#,##0.00 ₺" } }
        ],
        "colW": {}, "merges": [], "freeze": { "r": 3, "c": 0 },
        "condFormats": [], "validations": [], "charts": [], "pivots": []
      }
    ]
  }
}
```

## Klavye kısayolları

| Kısayol | İşlev |
|---|---|
| `Ctrl+K` | Komut paleti |
| `Ctrl+S` / `Ctrl+O` | Kaydet / Aç |
| `Ctrl+Z` / `Ctrl+Y` | Geri al / Yinele |
| `Ctrl+B` `Ctrl+I` `Ctrl+U` | Kalın / İtalik / Altı çizili |
| `Alt+=` | Otomatik toplam |
| `F2` | Hücreyi düzenle |
| `F4` | Başvuruyu mutlak/göreli yap |
| `Ctrl+Shift+L` | Filtre aç/kapat |
| `Ctrl+;` | Bugünün tarihi |
| `` Ctrl+` `` | Formülleri göster |

Tam liste uygulamada **Yardım → Klavye kısayolları** altındadır.

## Proje yapısı

```
index.html            Uygulama kabuğu
css/style.css         Açık/koyu tema ve tüm bileşenler
js/
  util.js             Yardımcılar (adres dönüşümü, metin katlama)
  format.js           Sayı/tarih biçimleme ve girdi ayrıştırma
  formula.js          Formül sözcük çözümleyici ve ayrıştırıcı
  engine.js           Hesap motoru, bağımlılık takibi
  functions.js        Fonksiyon kütüphanesi (TR + EN adlar)
  model.js            Çalışma kitabı, sayfa, geri al/yinele
  explain.js          Formül açıklama, adım adım hesap, hata yardımı
  features.js         Sıralama, filtre, temizlik araçları, koşullu biçim
  io.js               .paxcel / .xlsx / .csv okuma-yazma
  grid.js             Canvas tabanlı tablo görünümü
  charts.js           Grafikler (Chart.js)
  pivot.js            Özet tablolar
  templates.js        Hazır şablonlar
  ui.js               Şerit menü, panel, iletişim kutuları
  app.js              Uygulama, komutlar, dosya işlemleri
desktop/
  main.js             Masaüstü uygulaması (Electron): pencere, dosya açma/kaydetme
  preload.js          Sayfa ile masaüstü arasındaki güvenli köprü
  make-icons.js       SVG simgelerden .ico ve Store görsellerini üretir (npm run icons)
build/                Kurulum simgeleri ve "Birlikte aç" kayıt betiği
  appx/               Microsoft Store karo ve logo görselleri
  appx-extensions.xml Store paketinde Excel dosyaları için "Birlikte aç" kaydı
vendor/               Kütüphaneler (internet olmadan çalışsın diye yerel)
sw.js                 Çevrimdışı önbellek (web sürümü)
manifest.webmanifest  PWA ve dosya ilişkilendirme (web sürümü)
```

Kullanılan kütüphaneler: [Electron](https://www.electronjs.org/) (masaüstü uygulaması), [xlsx-js-style](https://github.com/gitbrent/xlsx-js-style) (Excel okuma/yazma), [Chart.js](https://www.chartjs.org/) (grafikler), [Lucide](https://lucide.dev/) (simgeler).

## Lisans

[MIT](LICENSE)
