# Zakria Khan Tex

Clothing brand ka stock system (mobile aur computer dono par).

- New Product: name, than, meter, product rate, sell rate (product price, sell price aur munafa khud nikalta hai); than/meter shuru ka stock ban jata hai
- Hisaab meter mein, saath than ki ginti
- Supplier bill (naya product khud stock mein, rate update), aur customer bill (print / PDF / WhatsApp): left se Than, Name, Meter, Rate, Total (meter x rate); stock khud calculate hota hai
- Standard / non-standard than, bill par discount
- Stock List, Balance Sheet
- Day Book (din ke hisaab se), banks aur cheque books
- Customers, suppliers aur baqi (udhaar)
- Backup download aur restore

## Online dukaan
Customer link: `.../zakria-khan-tex/shop/`. App mein **Online Shop** se photo aur tafseel save karein,
`catalog.json` banayein aur `docs/shop/` mein upload karein. Order WhatsApp par aata hai.

## Phone par chalana
GitHub mein: Settings > Pages > Deploy from a branch > `main` / `docs` > Save.
Phir diya gaya link phone par kholein aur "Add to Home screen" karein.

## Data
Data abhi sirf phone ke browser mein rehta hai (GitHub par nahi jata).
Baad mein apne computer/server par rakhne ke liye `docs/js/storage.js` badalni hogi
(aur server ka program banana hoga).

## Baad mein
- Apne computer par data store karne wala server
- Online payment
