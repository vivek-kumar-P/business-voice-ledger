# Voice Parsing Sample Sentences (Phase 3 — Step 1)

Use these 8 sample sentences to test `POST /voice/parse` in Swagger UI (`http://127.0.0.1:8000/docs`).
None of these calls save to the database — they return a draft JSON object with `missing_fields` and `confidence_notes`.

---

## Purchases (3)

1. **Multi-item Hinglish purchase (credit, relative date):**
   > Kal Mahalaxmi Textile se 50 piece cotton shirt dhai sau rupaye mein aur 20 piece jeans 480 mein udhaar pe liya

2. **English purchase with meters & partial payment:**
   > Bought 120 meters rayon fabric at 110 per meter from Kaveri Cotton on Friday, paid 5000 by UPI, rest partial

3. **Missing fields + fuzzy supplier test (unresolved supplier & missing price):**
   > Parso Ravi Garments se 3 dozen polo t-shirt liya cash mein

---

## Sales (3)

4. **Hinglish daily sales with cash + UPI:**
   > Aaj total sale 24 hazaar hua, 14 hazaar cash aur 10 hazaar UPI mein aaya, 32 bills bane

5. **English daily sales with credit given:**
   > Yesterday total sales was 18500, cash 8000, online 7500, credit given 3000

6. **Weekly sales with Indian number format (lakh):**
   > Last Monday se weekly sale 1.5 lakh tha, cash 60000 aur online 90000

---

## Expenses (2)

7. **Hinglish/Kannada mixed expense (electricity):**
   > Ivattu shop ka bijli bill dhai hazaar rupaye UPI se bhara

8. **English recurring expense (rent):**
   > Paid 15000 shop rent to Rameshbhai by bank transfer today, monthly recurring
