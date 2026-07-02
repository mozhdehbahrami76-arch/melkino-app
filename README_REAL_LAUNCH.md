# MELKINO — نسخه کامل‌تر برای لانچ واقعی

این نسخه ظاهر اصلی `2.zip` را نگه می‌دارد و لایه‌های واقعی‌تر زیر را اضافه کرده است:

- اتصال Firebase از `melkino-firebase.js`
- Firestore برای `properties`, `users`, `service_requests`, `support_tickets`, `codes`, `marketers`, `agency_pages`, `settings`
- Firebase Storage برای آپلود عکس‌های ملک
- Firebase Hosting config با routeهای `/panel` و `/admin`
- Firestore Rules، Storage Rules و Firestore Indexes
- fallback کامل با `localStorage` اگر Firebase یا اینترنت قطع باشد

## مراحل فعال‌سازی واقعی در Firebase Console

1. Firebase Console را باز کن و پروژه `melkino-app-a4727` یا پروژه اصلی خودت را انتخاب کن.
2. Authentication را فعال کن:
   - Sign-in method
   - Anonymous را Enable کن
   - Email/Password را هم Enable کن، مخصوصاً برای ادمین واقعی
3. Firestore Database را بساز:
   - Start in production mode یا test mode مهم نیست، چون فایل `firestore.rules` بعداً deploy می‌شود.
4. Storage را فعال کن.
5. در `melkino-firebase.js` کانفیگ واقعی Web App خودت را چک کن.
6. Firebase CLI:

```bash
npm install
npx firebase login
npx firebase use melkino-app-a4727
npm run deploy
```

بعد از Deploy، سایت روی آدرس Firebase Hosting پروژه در دسترس می‌شود.

## صفحات اصلی

- صفحه اصلی: `index.html`
- پنل بنگاه‌دار: `panel.html` یا `/panel`
- پنل مدیریت: `admin.html` یا `/admin`

## ورود تست محلی

- بنگاه‌دار تست: `M-4821`
- ادمین تست محلی: username=`admin` password=`1234`

## نکته امنیتی مهم

برای دمو و لانچ اولیه، سیستم با Anonymous Auth هم کار می‌کند تا ثبت ملک، آپلود عکس و درخواست‌ها از کار نیفتد. برای نسخه production جدی، بهتر است ورود واقعی Email/Password یا OTP پیامکی پیاده شود و Rules بر اساس نقش واقعی کاربر سخت‌گیرتر شوند.
