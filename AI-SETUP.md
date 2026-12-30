# ตั้งค่า AI-assisted ADR Analysis

หน้าเว็บ GitHub Pages ไม่สามารถเก็บ API key อย่างปลอดภัยได้ จึงแยก AI backend เป็น Cloudflare Worker

## 1. Deploy Worker
1. เข้า https://dash.cloudflare.com/ และเลือก Workers & Pages
2. Create application → Create Worker ตั้งชื่อ เช่น `pharmacy-adr-ai`
3. เปิด Edit code แล้วแทนที่โค้ดด้วยไฟล์ `worker.js` ใน repository นี้ จากนั้น Deploy
4. เข้า Worker → Settings → Variables and Secrets → Add secret
   - Name: `OPENAI_API_KEY`
   - Value: API key ของ OpenAI
5. (แนะนำ) เพิ่ม Variable `ALLOWED_ORIGIN` เป็น `https://kiskhajonst-afk.github.io`
6. (ไม่บังคับ) เพิ่ม Variable `OPENAI_MODEL` เป็น `gpt-4.1-mini` หากต้องการระบุโมเดลอื่นที่บัญชี API ใช้งานได้

## 2. เชื่อมหน้าเว็บ
1. เปิด https://kiskhajonst-afk.github.io/pharmacy-clinical-hub/
2. ไปที่ “วิเคราะห์ ADR เบื้องต้น” → “AI-assisted ADR Analysis”
3. วาง Worker URL เช่น `https://pharmacy-adr-ai.<บัญชี>.workers.dev/analyze`
4. กด “บันทึก URL สำหรับครั้งนี้” แล้วกด “ส่งข้อมูลให้ AI วิเคราะห์”
   - URL จะเก็บไว้เฉพาะในหน่วยความจำของหน้าเว็บ ไม่ได้บันทึกถาวร

## 3. ข้อควรระวัง
- การกดวิเคราะห์จะส่งข้อความและภาพที่เลือกไปยัง Cloudflare Worker และ OpenAI API เพื่อประมวลผล อย่าส่งชื่อ-นามสกุล HN เลขบัตรประชาชน หรือข้อมูลระบุตัวบุคคล ใช้รหัสเคสแทน และต้องได้รับอนุญาตตามนโยบายหน่วยงานก่อนใช้ข้อมูลผู้ป่วยจริง
- API key อยู่ใน Worker Secret เท่านั้น ห้ามใส่ใน HTML/JavaScript
- ตั้งค่า Usage limit/Budget alert ใน OpenAI Platform และจำกัด Origin ตามข้อ 1
- AI อาจอ่านภาพผิดหรือให้เหตุผลคลาดเคลื่อน ต้องให้เภสัชกร/แพทย์ตรวจสอบทุกครั้ง ไม่ใช่เครื่องมือวินิจฉัยหรือสั่งการรักษา
- ไม่ควรใช้ภาพที่มีใบหน้า ป้ายชื่อ หรือข้อมูลระบุตัวผู้ป่วย
