# AltSatır

AltSatır, ana dili Türkçe olan kullanıcıların bir dizi veya filmi izlemeden önce İngilizce altyazısına çalışmasını ve izlerken konuşmaları kolayca yakalamasını sağlayan bir web uygulamasıdır. İngilizce altyazıyı (ve isteğe bağlı Türkçe altyazıyı) yükleyerek, metin yapıştırarak veya yerleşik örnek sahneyle hemen çalışmaya başlayabilirsiniz.

Uygulama HTML, CSS ve JavaScript ile hazırlanmıştır. Derleme, hesap oluşturma, veritabanı veya uygulamaya ait bir arka uç sunucusu gerektirmez.

## Özellikler

- **Üç hızlı başlangıç yolu:**
  - İngilizce **SRT ve VTT** dosyalarını seçerek veya sürükleyip bırakarak yükleme.
  - UTF-8, Windows-1254/ISO-8859-9 ve UTF-16 altyazıları otomatik çözümleme.
  - **İsteğe bağlı Türkçe altyazı (.srt / .vtt) eşleştirme:** Aynı bölümün Türkçe altyazısını ekleyip çevrimdışı, anında ve doğal insan çevirisiyle çalışma; zaman kayması için `±0.5 sn` senkron kaydırma.
  - **Metin yapıştırma:** Zaman kodu olmayan düz İngilizce diyalog, makale veya şarkı sözlerini otomatik cümlelere bölerek çalışma.
  - **Yerleşik örnek sahne:** Ana ekrandan çift altyazılı 16 satırlık hazır sahneyi tek tıkla deneyin; başlangıç seçeneklerinde Türkçe altyazıyı kapatabilirsiniz.
- Türkçe altyazıyı başlangıçta **Türkçe altyazı ekle** bölümünden İngilizce dosyadan önce veya çalışma ekranında **Araçlar → Ayarlar** üzerinden ekleyebilirsiniz. **Araçlar → Ara ve filtrele**, arama ve diğer çalışma araçlarını; **Cümle listesi** tüm satırları açar. Büyük önceki/sonraki kelime düğmeleri diğer çalışma araçlarındadır.
- **Akıllı kalıp ve konuşma dili algılama:**
  - `web/idioms.js` içinde 91 deyim, ~100 yaygın dizi/film fiil kalıbı (`phrasal verb`, iyelik zamiri ve çekim desteğiyle) ve ~35 günlük konuşma kalıbı.
  - Günlük konuşma kısaltmaları (`gonna`, `wanna`, `gotta`, `dunno`, `kinda` vb.) ve standart kısaltmalar (`I'd`, `won't`, `let's`) için tıklayınca çevrimdışı açılım ve Türkçe anlam.
  - `web/study-tools.js` içinde 43 çok anlamlı kelime için cümledeki ipuçlarına göre çevrimdışı bağlam anlamı.
- **Aktif hatırlama ve akıcı seslendirme:**
  - **Kendini dene (`T`):** Cümledeki Türkçe çeviriyi bulanıklaştırarak önce kendinizin tahmin etmesini sağlar; tek tıkla veya `T` / `Enter` ile açılır.
  - **Dinleme ve Oto-oku:** `0,65× – 1,15×` hız seçimi, `0,7×` tek tık yavaş tekrar (`R`), tarayıcıdaki en iyi İngilizce sesi seçme ve yeni cümleye geçince otomatik seslendirme.
  - Yüzen kelime kartında **← Genişlet / Genişlet →** düğmeleriyle tek tıkta çok kelimeli ifadeler seçme ve çevirme.
- **Bölüm Özeti (İzlemeden önce hazırlık):**
  - Bölümdeki toplam cümle, benzersiz kelime, konuşma hızı (`kelime/dk`), tespit edilen tüm deyim/fiil kalıpları/konuşma dili ifadeleri ve sık geçen kelimeler tek çekmecede; tek tıkla ilgili sahneye atlama veya listeye ekleme.
- **Kelime Listesi, Aralıklı Tekrar (SRS) ve Boşluk Doldurma:**
  - Kişisel kelime listesinde arama, durum filtresi (`Tümü` / `Tekrar zamanı` / `Öğrenildi`), kelime/cümle dinleme, satır içi anlam düzenleme ve sahneye geri atlama.
  - **Kartlarla Tekrar:** `Tekrar sor`, `İyi`, `Kolay` değerlendirmeleriyle aralıklı tekrar (SRS) planlaması.
  - **Boşluk Doldurma (`Cloze`):** Kaydedilen kelimeleri kendi film/dizi cümlesi içinde boşluk bırakarak pratik etme.
  - **Anki TSV ve JSON yedek:** Anki uyumlu `.tsv` dışa aktarımı ve kelime listesini `.json` olarak dışa/içe aktarma.
- **Okuma konforu:** Açık, Sepya, Koyu ve Sistem teması; yazı boyutu (`14–24 px`) ve satır aralığı ayarları; mobil ve masaüstü için odaklı arayüz.
- **Öğrenme rotası:** **Araçlar → Hazırlan** bölüm özetini, çalışma ekranındaki **Tekrar et** kayıtlı kelimelerle çalışmayı açar. İlerleme yalnızca gezilen gerçek cümleleri gösterir.

## Çalıştırma

### Yerel HTTP sunucusu

Projeyi herhangi bir statik dosya sunucusuyla `web` klasörünü kök dizin olarak kullanarak çalıştırabilirsiniz.

**Python 3 kuruluysa:**

```sh
python -m http.server 8765 --bind 127.0.0.1 --directory web
```

**Node.js ile:**

`web/index.html` dosyasını doğrudan tarayıcıda açabilir veya herhangi bir statik sunucuyla `web/` klasörünü sunabilirsiniz.

## Vercel'de yayınlama

Depoyu Vercel'e bağlarken **Root Directory** olarak proje kökünü (`.`) seçin. Kök dizindeki `vercel.json`, statik yayın klasörünü `web` olarak ayarlar; paket kurulumu veya derleme komutu gerekmez.

## Klavye kısayolları

| Tuş | İşlev |
| --- | --- |
| `↓` / `J` | Sonraki cümleye geçer ve çevirisini açar. |
| `↑` / `K` | Önceki cümleye geçer ve çevirisini açar. |
| `→` / `←` | Seçili cümlede sonraki/önceki kelimenin anlamını açar. |
| `Shift + → / ←` | Seçili kelimeden başlayarak ifadeyi genişletir veya daraltır. |
| `Boşluk` | Seçili cümleyi seslendirir veya sesi durdurur. |
| `R` | Seçili cümleyi `0,7×` yavaş hızda dinletir. |
| `T` / `Enter` | **Kendini dene** modunda çeviriyi açar veya gizler. |
| `B` | Aktif cümleyi **Sonra bak** olarak işaretler / kaldırır. |
| `S` | Açık olan kelime veya ifadeyi kelime listesine kaydeder. |
| `/` | Arama alanına odaklanır. |
| `?` | Kısayol penceresini açar / kapatır. |
| `Esc` | Kelime kartını, çekmeceleri veya seslendirmeyi kapatır. |

## Çeviri ve veri kullanımı

- Altyazı dosyaları yalnızca tarayıcıda okunur; uygulama dosyaların tamamını bir sunucuya yüklemez.
- Türkçe altyazı yüklendiğinde eşleştirilen satırlar tamamen çevrimdışı gösterilir ve harici çeviri servisine gönderilmez.
- Türkçe altyazı yoksa önce tarayıcının `Translator` API'si kontrol edilir; kullanılamıyorsa seçili cümle veya kelime **MyMemory** hizmetine gönderilir.
- Son çalışma, Türkçe eşleme, işaretler, çeviri önbelleği (en fazla 2000 kayıt / 500.000 karakter) ve kelime listesi (en fazla 2000 kayıt) `localStorage` içinde saklanır.

## Proje yapısı

```text
pestil-app/
├── README.md
├── vercel.json # Vercel statik yayın ayarları
├── tests/
│   ├── study-tools.test.cjs # Node birim testleri
│   └── ui-sample.srt        # Örnek SRT test dosyası
└── web/
    ├── index.html     # Sayfa yapısı, çalışma ekranı, çekmeceler ve kontroller
    ├── styles.css     # Açık / Sepya / Koyu tema tokenları ve mobil uyumlu tasarım
    ├── app.js         # Olay bağlama ve uygulamayı başlatma
    ├── session.js     # Çalışma durumu, saklama ve çeviri kuyruğu
    ├── subtitles.js   # Altyazı ayrıştırma, yükleme ve çeviri
    ├── subtitle-codec.js # Altyazı karakter kodlamasını çözümleme
    ├── reader.js      # Çalışma ekranı, cümle ve kelime etkileşimleri
    ├── library.js     # Kelime listesi, tekrar, özet ve ayarlar
    ├── idioms.js      # Deyimler, fiil kalıpları, konuşma kısaltmaları ve örnek sahne
    ├── study-tools.js # Eşleştirme, düz metin, bağlam ipuçları, analiz ve SRS araçları
    ├── fonts/         # Yerel Balsamiq Sans başlık yazısı ve OFL lisansı
    └── favicon.svg    # Sekme simgesi
```

## Geliştirme ve kontrol

Node.js ile sözdizimi ve birim testlerini çalıştırabilirsiniz:

```sh
node --check web/idioms.js
node --check web/study-tools.js
node --check web/subtitle-codec.js
node --check web/session.js
node --check web/subtitles.js
node --check web/reader.js
node --check web/library.js
node --check web/app.js
node --test
```

## Sınırlar ve sorun giderme

- Dosya sınırları: 2 MB, 6000 satır, satır başına 1000 karakter ve toplam 500000 karakter. Geçersiz dakika/saniye değerleri kabul edilmez.
- Kodlama algılama önce UTF-8 ve UTF-16'yı, ardından Türkçe Windows-1254/ISO-8859-9'u dener. İşaretsiz dosyalarda otomatik algılama kesin değildir.
- Büyük altyazıların hazırlığı ve 200 satırlık ekran parçaları küçük iş dilimlerinde oluşturulur. Hazırlama sırasında iptal edilebilir; cihazın ve tarayıcının hızına göre bekleme süresi değişir.
- Güvenlik incelemesinin bulguları ve sınırları [SECURITY_REVIEW.md](SECURITY_REVIEW.md) içinde açıklanır.
- **Ses çıkmıyorsa:** Seslendirme desteği ve kullanılabilir İngilizce sesler tarayıcıya ve işletim sistemine bağlıdır; **Ayarlar → İngilizce ses** üzerinden farklı bir ses seçebilirsiniz.
- **Çeviri gelmiyorsa:** Aynı bölümün Türkçe `.srt`/`.vtt` dosyasını yükleyerek internet bağlantısı olmadan da çalışabilirsiniz.
