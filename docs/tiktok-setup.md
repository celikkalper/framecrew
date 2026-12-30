# Connecting TikTok

*(Türkçesi aşağıda.)*

The office **only reads** from TikTok: followers, views, likes, comments and shares for the **Statistics** tab. Posting stays by hand. It uses TikTok's official interface with **your own** TikTok app. Written in December 2026 from TikTok's documentation; TikTok moves its menus often.

**Good to know first:** TikTok approves apps for the public, not for private use. The office therefore works in the **Sandbox** of your app, which needs no review and takes up to 10 accounts that you add yourself. TikTok made it for trying things out and may limit it at any time.

**Once, for all your accounts**

1. [developers.tiktok.com](https://developers.tiktok.com): sign up, then your profile picture → **Manage apps** → **Connect an app**.
2. On the page of the app, turn the switch next to its name to **Sandbox** → **Create Sandbox**.
3. **Add products** → **Login Kit**. Choose the **Desktop** platform and enter exactly this redirect address: `http://127.0.0.1:3455/callback/`
4. **Scopes**: `user.info.basic`, `user.info.profile`, `user.info.stats` and `video.list`. Then **Apply changes**.
5. **Sandbox settings** → **Target users** → **Add account**: sign in with each TikTok account you want to connect. It can take an hour until TikTok knows it.

**For every TikTok account**

Say `Connect TikTok` in the office. The first time, a page on your own computer asks for the **Client key** and **Client secret** of the Sandbox ("Credentials" on the page of the app). Never paste them in the chat. Then TikTok's page opens: sign in with the right account and leave every permission on.

**What the numbers mean:** TikTok tells totals and nothing about earlier days. The office writes them down when it opens, every six hours and with "Refresh", and works out the days from the difference. So the first day shows totals only. What came in while the office was closed is added to the day it opened again. TikTok gives no reach, watch time or saves here, and nothing about private videos.

**Taking it back:** `npm run tiktok -- disconnect "<channel folder>"` deletes the connection from this computer. At TikTok: Settings → Security & permissions → Apps and services permissions.

---

# TikTok'u bağlama

Ofis TikTok'tan **yalnızca okur**: **İstatistik** sekmesi için takipçi, izlenme, beğeni, yorum ve paylaşma sayıları. Paylaşımı yine sen yaparsın. TikTok'un resmî arayüzünü **senin kendi** TikTok uygulamanla kullanır. Aralık 2026'da TikTok'un belgelerine göre yazıldı; TikTok menülerini sık değiştirir.

**Önce bilmen gereken:** TikTok, kişisel kullanım için olan uygulamaları onaylamıyor. Ofis bu yüzden uygulamanın **deneme alanında** (Sandbox) çalışır: inceleme gerekmez, senin eklediğin en çok 10 hesap bağlanabilir. TikTok burayı deneme için açmış; istediği zaman kısıtlayabilir.

**Bir kez, bütün hesaplar için**

1. [developers.tiktok.com](https://developers.tiktok.com): üye ol, sonra profil resmin → **Manage apps** → **Connect an app**.
2. Uygulamanın sayfasında adının yanındaki anahtarı **Sandbox**'a getir → **Create Sandbox**.
3. **Add products** → **Login Kit**. **Desktop** platformunu seç ve yönlendirme adresine tam olarak şunu yaz: `http://127.0.0.1:3455/callback/`
4. **Scopes**: `user.info.basic`, `user.info.profile`, `user.info.stats` ve `video.list`. Sonra **Apply changes**.
5. **Sandbox settings** → **Target users** → **Add account**: bağlamak istediğin her TikTok hesabıyla giriş yap. TikTok'un hesabı tanıması bir saat sürebilir.

**Her TikTok hesabı için**

Ofiste `TikTok'u bağla` de. İlk seferinde kendi bilgisayarında açılan bir sayfa, deneme alanının **Client key** ve **Client secret** değerlerini ister (uygulama sayfasındaki "Credentials" bölümü). Bunları sohbete asla yapıştırma. Sonra TikTok'un sayfası açılır: doğru hesapla giriş yap ve bütün izinleri açık bırak.

**Sayılar ne anlatır:** TikTok toplamları verir, geçmiş günleri vermez. Ofis bunları açılışta, altı saatte bir ve "Yenile" ile not eder, günleri aradaki farktan çıkarır. Bu yüzden ilk gün yalnızca toplamlar görünür. Ofis kapalıyken gelenler, yeniden açıldığı güne eklenir. TikTok burada erişim, izlenme süresi ve kaydetme sayısı vermez; gizli videolar da görünmez.

**Geri almak:** `npm run tiktok -- disconnect "<kanal klasörü>"` bağlantıyı bu bilgisayardan siler. TikTok tarafında: Ayarlar → Güvenlik ve izinler → Uygulama ve hizmet izinleri.
