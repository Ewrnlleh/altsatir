# AltSatır

AltSatır, ana dili Türkçe olan kullanıcıların bir dizi veya filmi izlemeden önce İngilizce altyazısına çalışmasını ve izlerken konuşmaları kolayca yakalamasını sağlayan bir web uygulamasıdır. İngilizce altyazıyı (ve isteğe bağlı Türkçe altyazıyı) yükleyerek, metin yapıştırarak veya yerleşik örnek sahneyle hemen çalışmaya başlayabilirsiniz.

Uygulama HTML, CSS ve JavaScript ile hazırlanmıştır. Derleme, hesap oluşturma, veritabanı veya uygulamaya ait bir arka uç sunucusu gerektirmez.

## Özellikler

- **Akıllı altyazı akışı ve üç hızlı başlangıç yolu:**
  - İngilizce **SRT, VTT, ASS/SSA ve `.zip` arşiv** dosyalarını açmadan doğrudan seçerek veya sürükleyip bırakarak yükleme; **İngilizce + Türkçe iki dosyayı** veya **sezonluk çok bölümlü (EN + TR) `.zip` paketlerini** dillerini ve bölüm kodlarını otomatik tanıyarak eşleştirip ilk bölümü açarken diğerlerini Sahne Kitaplığına ekleme.
  - UTF-8, Windows-1254/ISO-8859-9 ve UTF-16 altyazıları otomatik çözümleme.
  - **Türkçe altyazı eşleştirme ve Oto-hizala:** Aynı bölümün Türkçe altyazısını ekleyip çevrimdışı, anında ve doğal insan çevirisiyle çalışma; `±0.5 sn` ince ayar ve tek tıkla **Oto-hizala** zaman kayması tahmini.
  - **SDH efekt temizleme:** `[sighs]`, `(DOOR SLAMS)`, `♪` müzik/efekt etiketleri seslendirmede otomatik ayıklanır; ayarlardan canlı **Efektleri temizle (SDH)** seçeneğiyle ekrandan da gizlenebilir.
  - **YouTube zamanlı transkript ve çift dilli (EN + TR) metin yapıştırma:** YouTube'da *"Transkripti göster"* panelinden kopyalanan `0:12` / `1:04:22` zaman damgalı (iki satırlı veya satır içi) transkriptleri otomatik olarak zamanlı sahneye dönüştürür; isteğe bağlı **Türkçe metin kutusu** ya da tek kutuda `EN || TR` / `EN ⇥ TR` (Tab) satırlarıyla tamamen çevrimdışı çift dilli çalışma sahnesi oluşturur. Zaman kodu olmayan düz İngilizce metinleri de otomatik cümlelere böler.
  - **İlk açılış rehberi ve etkileşimli çalışma koçu:** Ana ekranda gizlenebilir **Nasıl çalışır?** bölümü ve seviyeye göre tek tıkla başlanan üç sahne (`A2` / `B1` / `B2`); çalışma ekranında kelimeye dokunma, kaydetme ve ilerleme adımlarını otomatik işaretleyen etkileşimli 3 adımlı koç çubuğu (`Araçlar → Rehberi göster` ile her zaman geri açılabilir).
  - **4 hazır kısa sahne + 10 uzun sahne paketi (A2–C1, toplam 240 ek çift dilli replik):** Ana ekrandan tek tıkla başlanabilen varsayılan *Kahve molası* (`A2–B1`) ve 3 kısa sahneye ek olarak **Hazır sahneler** sekmesinde seviye filtreli (`Tümü` / `A2` / `B1` / `B2–C1`) 10 tematik paket: *Otel girişi ve şehir rehberi* (`A2`), *Ev arkadaşı ve ev işleri* (`A2`), *Restoranda sipariş krizi* (`A2–B1`), *İş görüşmesi ve proje teslimi* (`B1`), *Acil serviste gece nöbeti* (`B1–B2`), *Ürün lansmanı ve ekip toplantısı* (`B1–B2`), *Sürpriz partide yanlış anlaşılma* (`B1–B2`), *Mahkemede çapraz sorgu* (`B2`), *Gece treni: klasik gerilim* (`B2–C1`) ve *Derin uzay: ilk sinyal* (`B2–C1`). Her biri 24 çift dilli replikten oluşur, tembel yüklenir ve Service Worker (`v22`) ile çevrimdışı önbelleklenir (`web/packs/*.json`).
  - **Sunucusuz tek bağlantı sahne paylaşımı (`#s=`):** Çalışma ekranındaki `Araçlar → Sahneyi paylaş` düğmesiyle aktif sahneyi (40 cümleden uzunsa aktif replik etrafında 15 cümlelik kesite otomatik kırparak) tarayıcı içi `deflate-raw` sıkıştırmasıyla URL hash'ine (`#s=...`) gömüp tek bağlantıyla paylaşabilirsiniz; alıcı bağlantıyı açtığında sahne sunucu gerekmeden doğrudan açılır.
- **Çoklu Bölüm Kitaplığı (Sahne Rafı + IndexedDB):**
  - Son çalışılan **10 bölüme kadar** ilerleme yüzdesi, işaretlenen satırlar, konum, medya senkronu ve Türkçe altyazı eşlemesiyle tarayıcıda (`IndexedDB` + `localStorage` önbelleğiyle 5 MB sınırına takılmadan) saklama; bölümler arası kayıpsız geçiş, tekli veya toplu raf temizleme.
- **Tam Çevrimdışı Deneyim (Çekirdek Sözlük + PWA):**
  - `web/dictionary.js` içinde **16.500+ kelimelik** (hastane/tıp, hukuk/polisiye ve drama terimleriyle genişletilmiş) CEFR seviyeli (`A1–C1`) çevrimdışı EN→TR çekirdek sözlük, düzensiz çekim çözümleyici (`knives → knife`, `whispering → whisper`) ve güvenli önek/sonek kök çözümleyici (`un-`, `re-`, `mis-`, `over-`, `under-`, `non-`, `pre-`, `dis-`, `-ness`, `-less`, `-ment`, `-able`, `-ible`, `-ful`). Tek kelime tıklandığında internet gerekmeden anında (`0 ms`) anlam açılır.
  - `web/manifest.webmanifest`, `web/sw.js` (App Shell Service Worker `v27`, `media-player.js`, `practice.js` ve 10 uzun sahne paketi dahil), üst çubuktaki **Uygulamayı kur** (PWA kurulum düğmesi + iOS Safari rehberi), **`file_handlers` & `share_target`** (kurulmuş PWA'da `.srt`/`.vtt`/`.ass`/`.zip` dosyalarını doğrudan açma ve mobilde *"Paylaş → AltSatır"* aktarımı) ve `web/icons/` altındaki iOS/Android PNG uygulama ikonlarıyla (`180×180`, `192×192`, `512×512`, `maskable`) telefona ve masaüstüne kurulabilir çevrimdışı PWA desteği; ayrıca `web/robots.txt`, `web/sitemap.xml`, `web/404.html` ve `WebApplication` JSON-LD yapısal verisi.
- **Yerel Video/Ses Senkronu, YouTube Resmi Embed ve Gömülü Altyazı Okuma (Shadowing Modu):**
  - Cihazdaki `.mp4`, `.webm`, `.mkv`, `.mov`, `.mp3`, `.m4a`, `.wav` dosyasını sunucuya yüklemeden (`URL.createObjectURL`) sahneye bağlama veya **YouTube resmi embed (`youtube-nocookie.com`)** bağlantısıyla (Metin yapıştır ekranı, `Ayarlar` veya tarayıcı eklentisi üzerinden) video indirmeden aktif replikte **`Repliği oynat` (`P`), `İzle ve çalış` (tek tıkla büyütme + sonda otomatik duraklatma), `Döngü` (`L`), `Sonda dur`, `Takip` ve `±0.5 sn` senkron** kullanma; video oynarken bir kelimeye dokunduğunuzda oynatma otomatik duraklar ve kelime kartındaki **`Videoyu sürdür`** düğmesiyle kaldığı yerden devam eder. `.mkv`/`.webm` (`SRT`, `ASS/SSA`, `WebVTT`) ve `.mp4`/`.mov` (`tx3g`/`mov_text`, `wvtt`, `stpp`) videolarının içine gömülü İngilizce (ve varsa Türkçe) altyazı kanallarını tarayıcıda parça parça (`Blob.slice`) otomatik ayıklama; birden fazla gömülü kanalda **EN / TR kanal seçici**, tarayıcı desteklemezse **Dolby AC3/DTS sessiz ses uyarısı**, harici `.srt` ile video arasında **`±0.5 sn` medya senkron kaydırma** ve Türkçe altyazı yoksa İngilizce altyazının otomatik Türkçe çevirisi.
  - **Büyüt ve altyazılı Tam ekran (`F`):** Video büyütüldüğünde veya tam ekrana alındığında aktif İngilizce altyazı (tıklanabilir kelimeler ve anında sözlük kartıyla) ile Türkçe altyazı veya otomatik çeviri videonun hemen altında canlı görünür; yerel `<video>` tam ekranında `VTTCue` yedeği devreye girer. Repliğe tıklayınca videoyu o ana sarma, zaman çubuğu sarıldığında altyazıyı takip etme, **Repliği oynat (`P`)**, **Döngü (`L`)**, **Sonda dur** ve **Takip**.
- **Akıllı kalıp, dilbilgisi ve konuşma dili algılama:**
  - `web/idioms.js` içinde **708 benzersiz dizi/film deyimi, fiil kalıbı (`phrasal verb`) ve günlük konuşma ifadesi** (hastane, hukuk/polisiye, mülakat, seyahat ve drama kalıpları dahil; iyelik zamiri, ayrılabilir zamir ve çekim desteğiyle).
  - **Otomatik Dilbilgisi Kalıbı ve "Neden Duyamadım?" (Hızlı Konuşma) Yakalayıcıları:** Türk öğrencilerin dizilerde en çok takıldığı 16 dilbilgisi yapısını (`should have + V3`, `If I were you`, `used to / be used to + V-ing`, `have been + V-ing`, `get something done`, `is being + V3`, `no matter what`, `had better` vb.) ve 12 hızlı konuşma / ses birleşmesi kuralını (`did you → dicu`, `going to + fiil → gonna`, `have to → hafta`, `out of → outta`, `could have → coulda`, `tell him → tell'im` H-düşmesi vb.) cümlede otomatik tespit eder; satır kartında, kelime balonunda (`Dilbilgisi yapısı` / `Hızlı konuşma`) ve Bölüm Özeti çekmecesinde kısa Türkçe açıklama sunar.
  - Günlük konuşma kısaltmaları (`gonna`, `wanna`, `gotta`, `dunno`, `kinda`), modern dizi argosu (`lowkey`, `sketchy`, `legit`, `busted`, `ghosted`, `salty`, `shady`, `cringe`, `vibe`) ve standart kısaltmalar (`I'd`, `won't`, `let's`) için tıklayınca çevrimdışı açılım ve Türkçe anlam.
  - `web/study-tools.js` içinde **142 çok anlamlı kelime** için cümledeki ipuçlarına göre çevrimdışı bağlam anlamı.
- **Aktif hatırlama, hızlı mod çubuğu, akıcı seslendirme ve cihaz içi telaffuz kaydı:**
  - Çalışma ekranında tek tıkla erişilen hızlı çubuk (**Kendini dene**, **Önce dinle**, **Oto-oku**, **Cümle listesi**, **Medya bağla**); **Dikte**, **Cümle diz** ve **Telaffuz** `Araçlar` menüsündedir.
  - **Önce dinle (kör dinleme modu):** Repliği önce yalnızca seslendirerek İngilizce ve Türkçe satırı bulanık tutar; `T`, `Enter` veya düğmeyle adım adım **Ses → İngilizce → Türkçe** sırasıyla açılır (büyütülmüş video ve tam ekran `VTTCue` dahil).
  - **Shadowing Telaffuz Kaydı ve Konuşma Kontrolü (`Telaffuz`):** Kendi sesinizi tamamen tarayıcı belleğinde (`MediaRecorder`, sunucuya göndermeden) kaydedip dinleme, **Karşılaştır** ile önce orijinal repliği ardından kendi kaydınızı arka arkaya çalma ve destekleyen tarayıcılarda **Söyle ve kontrol et** (`SpeechRecognition`) ile okuduğunuz repliği kelime bazlı yeşil/kırmızı eşleşme farkıyla anında sınama (kayıt bitince mikrofon izleri anında kapatılır, cümle değişince bellek serbest bırakılır).
  - **Kendini dene (`T`):** Cümledeki Türkçe çeviriyi bulanıklaştırarak önce kendinizin tahmin etmesini sağlar; tek tıkla veya `T` / `Enter` ile açılır.
  - **Dinleme ve Oto-oku:** `0,65× – 1,15×` hız seçimi, `0,7×` tek tık yavaş tekrar (`R`), tarayıcıdaki en iyi İngilizce sesi seçme ve yeni cümleye geçince otomatik seslendirme.
  - Yüzen kelime kartında **← Genişlet / Genişlet →** düğmeleriyle tek tıkta çok kelimeli ifadeler seçme ve çevirme.
- **Bölüm Özeti (İzlemeden önce hazırlık + CEFR zorluk profili + Dilbilgisi + Yazdırma):**
  - Bölümdeki toplam cümle, benzersiz kelime, konuşma hızı (`kelime/dk`), **CEFR (`A1–C1`) seviye dağılımı** (`% A1–B1` / `% B2–C1`), **Üç dakikalık ön hazırlık** (izleme öncesi B2–C1 kelime ve deyimlerden oluşan 4 şıklı hızlı test; yanlış yanıtlananlar otomatik kelime listesine eklenir), **İleri Seviye (`B2–C1`) kelime listesi**, tespit edilen tüm deyim/fiil kalıpları/konuşma dili ifadeleri, **Yakalanan Dilbilgisi Yapıları** ve sık geçen kelimeler tek çekmecede; tek tıkla ilgili sahneye atlama, listeye ekleme, **Biliyorum** ile zaten bilinen kelimeleri sonraki bölümlerde de gizleme ve **Yazdır** ile temiz çalışma kâğıdı/PDF çıktısı alma.
- **Kelime Listesi, Günlük Tek Tıkla Karma Tekrar, Aralıklı Tekrar (SRS), Boşluk Doldurma, Dikte, 4 Şıklı Test ve Cümle Dizme:**
  - **Günlük Tek Tıkla Karma Tekrar, Haftalık Özet, Ayarlanabilir Hedef ve Zorlandıklarım Turu:** Ana ekranda ve Kelime Listem çekmecesinin üstünde ayarlanabilir günlük hedef (`5 / 10 / 15 / 20`), son 7 günlük aktivite noktaları, öğrenme aşamaları (`Yeni` / `Öğreniliyor` / `Kalıcı`), gün serisi ve zorlanılan kelimeler (`Zorlandıklarımı çalış`) görünür; **`Tekrara başla`** tekrar zamanı gelen kelimeleri 4 şıklı test, boşluk doldurma ve kart değerlendirmesi karmasıyla çalıştırır (tam yedekle cihazlar arasında taşınır).
  - Kişisel kelime listesinde arama, **bölüm filtresi (`Tüm bölümler` / `Sadece bu bölüm`)**, durum filtresi (`Tümü` / `Tekrar zamanı` / `Öğrenildi`), **cümle içinde hedef kelime vurgulama**, **kişisel not ekleme/düzenleme**, kelime/cümle dinleme ve sahneye geri atlama.
  - **Kartlarla Tekrar:** `Tekrar` (`1`), `Zor` (`2`), `İyi` (`3`), `Kolay` (`4`) değerlendirmeleriyle aralıklı tekrar (SRS) planlaması ve bölüm odaklı çalışma kapsamı.
  - **Boşluk Doldurma (`Cloze`):** Kaydedilen kelimeleri kendi film/dizi cümlesi içinde boşluk bırakarak pratik etme.
  - **Dinle ve Yaz (`Dikte`):** Aktif sahne veya kayıtlı kelime cümlelerini dinleyip yazma, kademeli kelime/ilk-harf ipuçları, bağlı yerel medya/YouTube'dan sahne sesi dinleme ve kelime bazlı fark (LCS) değerlendirmesi.
  - **4 Şıklı Mobil Hızlı Test (`Test` sekmesi):** Mobilde klavyeyle yazmadan tek elle pratik yapmak için kaydedilen kelimelerden (tek kelimede bile sözlük çeldiricileriyle) kendi film cümlesi içinde 4 şıklı çoktan seçmeli test üretir; yanıtlar doğrudan SRS tekrarını günceller ve masaüstünde `1`–`4` / `Enter` tuşlarıyla çalışır.
  - **Cümle Dizme (`Dizme` sekmesi / `Araçlar → Cümle diz`):** Aktif sahnedeki dilbilgisi ve deyim kalıplı cümleleri önceliklendirerek (veya kayıtlı kelime cümlelerinden) karışık kelimeleri doğru sıraya dizme egzersizi sunar; `1`–`9` / `Backspace` / `Enter` klavye kısayolları, kademeli sıradaki kelime ipucu ve SRS entegrasyonu içerir. Bölüm Özeti çekmecesindeki dilbilgisi yapılarından `Diz` düğmesiyle doğrudan açılabilir.
  - **Anki TSV, Kelime JSON, Yazdır/PDF ve Tam Yedekleme:** Anki uyumlu `.tsv` dışa aktarımı, yalnızca kelime listesi için `.json` yedeği, **Yazdır** ile yazdırılabilir kelime çalışma kâğıdı ve bilgisayardan telefona geçerken **Kelimeler + Bildiğin Kelimeler + Sahne Kitaplığı + Kaldığın Çalışma + Okuma Ayarları + Çeviri Önbelleği** verilerinin tamamını tek dosyada taşıyan **Tam yedek** (eski kelime yedekleriyle tam uyumlu).
- **Tarayıcı Eklentisi (Chrome / Edge — Manifest V3):**
  - `extension/` klasöründeki hafif Manifest V3 eklentisi ile (`Alt+Shift+S` hızlı açılış, `Alt+Shift+C` veya YouTube oynatıcıdaki **`+ AltSatır`** düğmesiyle tek tıkla Replik Sepetine ekleme) YouTube (`watch`, `shorts`, `live`, `embed`) altyazılarını (İngilizce + varsa Türkçe + video kimliği; altyazının ya da transkript panelinin açık olması gerekmez) veya HTML5 `<video>` altyazılarını tek tıkla mevcut açık AltSatır sekmesine odaklanarak (veya yeni sekmede) **Tüm Bölümü AltSatır'da Aç**, **Aktif Kesiti Gönder (±3 satır)**, **🧺 Replik Sepeti'ne Ekle** (farklı videolardan seçili replikleri biriktirip tek çalışma listesi olarak açma) veya **`.srt` Kopyala / İndir** seçenekleriyle doğrudan AltSatır'a aktarabilirsiniz. Mağaza yüklemesine hazır ZIP paketi `npm run pack:ext` ile bağımlılıksız oluşturulur. Kurulum adımları için [extension/README.md](extension/README.md) dosyasına bakın.
- **Okuma konforu ve tek elle mobil akış:** Açık, Sepya, Koyu ve Sistem teması; yazı boyutu (`14–24 px`) ve satır aralığı ayarları; mobilde kelime kartının başparmak bölgesinde sabit alt çekmece olarak açılması, alt gezinme çubuğunda `0,7×` yavaş dinleme düğmesi, tek satırlı kaydırılabilir hızlı mod şeridi, kategorili `Araçlar` menüsü ve telefonda aktif cümle kartını sola/sağa kaydırarak (`← / →`) replik değiştirme.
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

`web/` içinde bir dosya değiştiğinde `web/sw.js` içindeki `CACHE_NAME` sürümünü de artırın. Siteyi daha önce açmış ziyaretçiler dosyaları kendi önbelleklerinden görür; yenilerini ancak sürüm değişince, hepsini birlikte alır.

## Klavye kısayolları

| Tuş | İşlev |
| --- | --- |
| `↓` / `J` | Sonraki cümleye geçer ve çevirisini açar. |
| `↑` / `K` | Önceki cümleye geçer ve çevirisini açar. |
| `Kaydır (← / →)` | Telefonda aktif cümle kartında veya büyütülmüş video altyazısında sonraki/önceki repliğe geçer. |
| `→` / `←` | Seçili cümlede sonraki/önceki kelimenin anlamını açar. |
| `Shift + → / ←` | Seçili kelimeden başlayarak ifadeyi genişletir veya daraltır. |
| `Boşluk` | Seçili cümleyi seslendirir veya sesi durdurur (kartlarda cevabı açar). |
| `R` | Seçili cümleyi `0,7×` yavaş hızda dinletir. |
| `P` | Bağlı yerel video/seste aktif repliği oynatır veya duraklatır. |
| `L` | Yerel medya replik döngüsünü (`A-B`) açar veya kapatır. |
| `F` | Videoyu altyazı ve çeviriyle tam ekran açar veya kapatır. |
| `T` / `Enter` | **Kendini dene** veya **Önce dinle** modunda İngilizceyi ve çeviriyi adım adım açar veya gizler. |
| `B` | Aktif cümleyi **Sonra bak** olarak işaretler / kaldırır. |
| `S` | Açık olan kelime veya ifadeyi kelime listesine kaydeder. |
| `1`–`9` | Kart tekrarında `1–4` ile SRS değerlendirmesi, **Test** sekmesinde `1–4` ile şık seçimi, **Dizme** sekmesinde `1–9` ile kelime ekleme (`Backspace` geri al, `Enter` kontrol/sonraki). |
| `/` | Arama alanına odaklanır. |
| `?` | Kısayol penceresini açar / kapatır. |
| `Esc` | Kelime kartını, çekmeceleri veya seslendirmeyi kapatır. |

## Çeviri ve veri kullanımı

- Altyazı ve yerel video/ses dosyaları yalnızca tarayıcıda okunur; uygulama dosyaları hiçbir sunucuya yüklemez.
- Türkçe altyazı yüklendiğinde eşleştirilen satırlar tamamen çevrimdışı gösterilir; tek kelime tıklamaları önce yerleşik deyim, dilbilgisi yapısı, konuşma dili, bağlam ve **16.500+ kelimelik çevrimdışı çekirdek sözlükten** çözülür.
- Çevrimdışı eşleşme yoksa önce tarayıcının `Translator` API'si kontrol edilir; kullanılamıyorsa seçili cümle veya kelime **MyMemory** hizmetine gönderilir (Ayarlar'da isteğe bağlı e-posta girilerek ücretsiz günlük kota 10× artırılabilir). Çevrimdışı veya kota dolumu durumunda yerleşik sözlükten cümledeki önemli kelime ve kalıpların anlam özeti yedek olarak gösterilir.
- Son çalışma, Sahne Rafı (en fazla 10 bölüm), Türkçe eşleme, medya senkron ofseti, işaretler, çeviri önbelleği, kişisel kelime listesi, "Biliyorum" olarak işaretlenen kelimeler ve okuma ayarları `IndexedDB` (`altsatir-db-v1`) ve `localStorage` içinde yedekli olarak saklanır (`localStorage` kotası dolduğunda `IndexedDB` ile kayıpsız devam eder).

## Proje yapısı

```text
altsatir/
├── .github/workflows/ci.yml # GitHub Actions otomatik sözdizimi ve birim testi hattı
├── LICENSE                  # MIT Lisansı
├── package.json             # Bağımlılıksız npm run check / npm test komut tanımları
├── README.md
├── SECURITY_REVIEW.md
├── UI_REVIEW.md
├── vercel.json              # Vercel statik yayın ve CSP/SW/Permissions-Policy başlık ayarları
├── extension/               # Chrome / Edge Manifest V3 tarayıcı eklentisi
│   ├── manifest.json        # MV3 eklenti tanımı ve kısıtlı izinler
│   ├── capture-core.js      # YouTube JSON3/XML/transkript ayrıştırıcı, kesit alma ve SRT üretici
│   ├── page-extractor.js    # Aktif sekmeden YouTube ve HTML5 video altyazısı okuma
│   ├── background.js        # MV3 servis çalışanı (Alt+Shift+C hızlı Replik Sepeti komutu)
│   ├── quick-button.js      # YouTube oynatıcı içine + AltSatır hızlı sepet düğmesi
│   ├── altsatir-bridge.js   # AltSatır sekmesine aynı-kaynak postMessage aktarım köprüsü
│   ├── popup.html / .css / .js # Eklenti açılır penceresi
│   ├── icons/               # Eklenti simgeleri (16 / 32 / 48 / 128 / 192 / 512 PNG)
│   └── README.md            # Chrome / Edge kurulum ve kullanım rehberi
├── scripts/
│   └── pack-extension.mjs   # Bağımlılıksız Chrome/Edge mağaza ZIP paketleyici (`npm run pack:ext`)
├── tests/
│   ├── fixtures/            # Geriye dönük uyumluluk test verileri
│   ├── browser-smoke.mjs    # Bağımlılıksız gerçek tarayıcı (CDP) + vercel.json CSP duman testi
│   ├── study-tools.test.cjs # Node birim testleri
│   └── ui-sample.srt        # Örnek SRT test dosyası
└── web/
    ├── index.html           # Sayfa yapısı, JSON-LD, çalışma ekranı, medya/YouTube/telaffuz sahnesi ve çekmeceler
    ├── 404.html             # Markalı Türkçe 404 sayfası (kök-göreli varlık yollarıyla)
    ├── robots.txt           # Arama motoru tarama kuralları
    ├── sitemap.xml          # Site haritası
    ├── styles.css           # Açık / Sepya / Koyu tema tokenları, yazdırma (@media print) ve mobil tasarım
    ├── manifest.webmanifest # Kurulabilir PWA manifesti (file_handlers ve share_target dahil)
    ├── sw.js                # Çevrimdışı App Shell Service Worker (v27) ve Web Share Target yönlendiricisi
    ├── theme.js             # Kayıtlı temayı sayfa çizilmeden uygulayan, <head> içindeki tek betik
    ├── dictionary.js        # 16.500+ kelimelik CEFR çevrimdışı EN->TR sözlük ve düzensiz kökler
    ├── idioms.js            # 708 benzersiz deyim, fiil kalıbı, argo/konuşma kısaltmaları, 4 kısa sahne ve 10 uzun paket kataloğu
    ├── packs/               # 10 çevrimdışı uzun çift dilli sahne paketi (A2–C1, toplam 240 replik)
    ├── study-tools.js       # Sözlük/ek-kök bulucu, 142 çok anlamlı kelimenin bağlam kuralları, dilbilgisi ve hızlı konuşma yakalayıcı, `#s=` paylaşım, test/dizme ve SRS
    ├── subtitle-codec.js    # Altyazı karakter kodlaması ve zip-bomb korumalı .zip açıcı
    ├── media-subtitles.js   # MKV/WebM ve MP4/MOV gömülü altyazı ayıklama ve AC3/DTS ses denetimi
    ├── session.js           # Çalışma durumu, IndexedDB + localStorage Sahne Rafı ve çeviri kuyruğu
    ├── subtitles.js         # SRT/VTT/ASS/YouTube ayrıştırma, çift/sezonluk dosya algılama ve medya bağlama
    ├── media-player.js      # Yerel video/ses, YouTube resmi embed senkronu, büyütme/tam ekran ve VTTCue modülü
    ├── reader.js            # Çalışma ekranı, dilbilgisi/deyim kartları, kör dinleme, telaffuz kaydı ve kelime etkileşimleri
    ├── library.js           # Sahne Rafı, hazır sahneler, kelime listesi, CEFR/dilbilgisi özeti ve yazdırma
    ├── practice.js          # SRS kartları, boşluk doldurma, dikte, 4 şıklı test, cümle dizme, günlük karma ve ön-hazırlık modülü
    ├── app.js               # Olay bağlama, kısayollar, eklenti postMessage köprüsü, PWA kurulum akışı ve SW kaydı
    ├── fonts/               # Yerel Atkinson Hyperlegible Next yazı tipi (400, 600, 700) ve OFL lisansı
    ├── stills/              # Hazır sahnelerin ve giriş ekranının çizimleri (SVG)
    ├── icons/               # Mobil PWA PNG ikonları (180, 192, 512, maskable) ve 1200×630 Open Graph kartı (`og-card.png`)
    └── favicon.svg          # Vektör sekme simgesi: perde ve altında iki altyazı satırı
```

## Geliştirme ve kontrol

Node.js ile sözdizimi, birim testleri ve gerçek tarayıcı + CSP duman testini çalıştırabilirsiniz (bağımlılık kurulumu gerekmez):

```sh
npm run check
npm test
npm run test:browser
npm run pack:ext
```

## Sınırlar ve sorun giderme

- Dosya sınırları: 2 MB, 6000 satır, satır başına 1000 karakter ve toplam 500000 karakter. Geçersiz dakika/saniye değerleri kabul edilmez.
- Kodlama algılama önce UTF-8 ve UTF-16'yı, ardından Türkçe Windows-1254/ISO-8859-9'u dener. İşaretsiz dosyalarda otomatik algılama kesin değildir.
- Büyük altyazıların hazırlığı ve 200 satırlık ekran parçaları küçük iş dilimlerinde oluşturulur. Hazırlama sırasında iptal edilebilir; cihazın ve tarayıcının hızına göre bekleme süresi değişir.
- Güvenlik incelemesinin bulguları ve sınırları [SECURITY_REVIEW.md](SECURITY_REVIEW.md) içinde açıklanır.
- **Ses çıkmıyorsa:** Seslendirme desteği ve kullanılabilir İngilizce sesler tarayıcıya ve işletim sistemine bağlıdır; **Ayarlar → İngilizce ses** üzerinden farklı bir ses seçebilirsiniz.
- **Çeviri gelmiyorsa:** Aynı bölümün Türkçe `.srt`/`.vtt` dosyasını yükleyerek internet bağlantısı olmadan da çalışabilirsiniz.
