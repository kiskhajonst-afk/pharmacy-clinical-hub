const cors = (origin) => ({
  "Access-Control-Allow-Origin": origin || "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Vary": "Origin"
});

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const allowed = env.ALLOWED_ORIGIN || "*";
    const allowOrigin = allowed === "*" || origin === allowed ? (allowed === "*" ? "*" : origin) : "";
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: cors(allowOrigin || "*") });
    }
    const headers = { ...cors(allowOrigin || "*"), "Content-Type": "application/json; charset=utf-8" };
    const json = (data, status=200) => new Response(JSON.stringify(data), { status, headers });
    if (allowed !== "*" && origin !== allowed) return json({ error: "Origin not allowed" }, 403);
    if (new URL(request.url).pathname !== "/analyze") return json({ error: "Not found" }, 404);
    if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
    if (!env.OPENAI_API_KEY) return json({ error: "ระบบยังไม่ได้ตั้งค่า OPENAI_API_KEY ใน Worker Secrets" }, 503);
    try {
      const body = await request.json();
      const clinicalText = String(body.text || "").trim();
      const images = Array.isArray(body.images) ? body.images : [];
      if (!clinicalText && images.length === 0) return json({ error: "กรุณาระบุข้อมูลทางคลินิกหรือภาพผื่น" }, 400);
      if (clinicalText.length > 30000) return json({ error: "ข้อความยาวเกิน 30,000 ตัวอักษร" }, 413);
      if (images.length > 6) return json({ error: "แนบภาพได้ไม่เกิน 6 ภาพต่อครั้ง" }, 413);
      const content = [{
        type: "input_text",
        text: `คุณเป็นผู้ช่วยสนับสนุนการประเมินอาการไม่พึงประสงค์จากยา (ADR) สำหรับเภสัชกรในโรงพยาบาล ตอบเป็นภาษาไทยเชิงวิชาชีพ กระชับแต่มีเหตุผล ห้ามสรุปเกินข้อมูลที่มี และห้ามวินิจฉัยยืนยันจากภาพเพียงอย่างเดียว

วิเคราะห์ข้อมูลต่อไปนี้โดย:
1) สรุปข้อมูลสำคัญและแยกข้อมูลที่พบจริงออกจากข้อมูลที่ยังไม่ทราบ
2) ประเมินลักษณะผื่นจากภาพที่แนบ (ถ้ามี): morphology, distribution, สี, pustules/vesicles/bullae, desquamation, necrosis/dusky area และข้อจำกัดของภาพ ระบุเฉพาะสิ่งที่มองเห็นได้จริง ห้ามอนุมาน mucosal involvement หรือ BSA หากภาพไม่รองรับ
3) ให้ differential diagnosis เรียงตามความเป็นไปได้ พร้อม supporting evidence และ evidence against / missing data โดยพิจารณา DRESS, AGEP, SJS/TEN, MPE, urticaria/anaphylaxis และสาเหตุอื่นตามบริบท
4) ประเมินความสัมพันธ์กับยาโดยพิจารณา drug chronology, latency, dechallenge, rechallenge และยาร่วม ห้ามใช้คะแนนเครื่องมือที่ไม่เหมาะกับ phenotype (RegiSCAR สำหรับ DRESS, EuroSCAR สำหรับ AGEP, ALDEN สำหรับ SJS/TEN)
5) ระบุ red flags และระดับความเร่งด่วน พร้อมสิ่งที่ควรตรวจ/ติดตามและการจัดการเบื้องต้นที่ควรหารือกับทีมรักษา
6) สร้าง Pharmacist Assessment/Note ที่คัดลอกไปใช้ได้ โดยใช้ถ้อยคำว่า "สงสัย" หรือ "เข้าได้กับ" เมื่อยังไม่ยืนยัน
7) ปิดท้ายด้วยข้อมูลสำคัญที่ต้องถาม/ตรวจเพิ่ม

หากสงสัย SCAR ให้เน้นการประเมินโดยแพทย์เร่งด่วนและการหยุดยาที่สงสัยร่วมกับทีมรักษา ห้ามเสนอ rechallenge ใน DRESS/SJS/TEN/AGEP โดยไม่มีผู้เชี่ยวชาญประเมิน

ข้อมูลทางคลินิก:
${clinicalText || "ไม่ได้ระบุข้อความทางคลินิก"}`
      }];
      for (const item of images) {
        if (!item || typeof item.data !== "string") continue;
        const match = item.data.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
        if (!match) return json({ error: "ชนิดภาพไม่รองรับ (รองรับ JPEG, PNG, WEBP)" }, 400);
        if (match[2].length > 7_000_000) return json({ error: "ไฟล์ภาพมีขนาดใหญ่เกินไป กรุณาย่อภาพก่อนอัปโหลด" }, 413);
        content.push({ type: "input_image", image_url: item.data, detail: "high" });
      }
      const upstream = await fetch("https://api.openai.com/v1/responses", {
        method: "POST",
        headers: { "Authorization": `Bearer ${env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: env.OPENAI_MODEL || "gpt-4.1-mini",
          input: [{ role: "user", content }],
          max_output_tokens: 1800
        })
      });
      const result = await upstream.json();
      if (!upstream.ok) {
        return json({ error: result.error?.message || "AI provider returned an error" }, upstream.status === 429 ? 429 : 502);
      }
      const output = (result.output || []).flatMap(x => x.content || []).filter(x => x.type === "output_text").map(x => x.text).join("\n").trim();
      if (!output) return json({ error: "AI ไม่ได้ส่งข้อความวิเคราะห์กลับมา" }, 502);
      return json({ analysis: output, model: env.OPENAI_MODEL || "gpt-4.1-mini" });
    } catch (error) {
      return json({ error: "ไม่สามารถประมวลผลคำขอได้: " + String(error?.message || error) }, 500);
    }
  }
};
