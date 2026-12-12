import "server-only";
import { isLaunched } from "./env";
import { log } from "./log";
import { maskPhoneForLog } from "./redact";

/**
 * SMS provider for OTPs, chosen by SMS_PROVIDER:
 *   console (default) — logs the code; nothing is sent. Pair with OTP_DEV_MODE="true".
 *   twilio            — TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM (number or Messaging Service SID "MG…")
 *   msg91             — MSG91_API_KEY (alias MSG91_AUTH_KEY), MSG91_TEMPLATE_ID (a DLT-approved OTP template using ##OTP##)
 *
 * Indian numbers: carriers require DLT registration (sender ID + template).
 * MSG91 handles this through its dashboard; Twilio needs a registered sender for India.
 */
export interface SmsProvider {
  name: string;
  sendOtp(phone: string, code: string): Promise<void>;
}

const required = (key: string) => {
  const v = process.env[key];
  if (!v) throw new Error(`${key} is not set`);
  return v;
};

class ConsoleSmsProvider implements SmsProvider {
  name = "console";
  async sendOtp(phone: string, code: string) {
    // The code is printed only on a developer's machine. On Vercel (QA, production) logs are kept and searchable,
    // so the code never goes there (D-071); demo mode shows it on screen instead.
    if (process.env.VERCEL) log.info("sms:console", "login code not sent (SMS_PROVIDER=console)", { phone });
    else console.log(`[sms:console] OTP for ${maskPhoneForLog(phone)}: ${code}`);
  }
}

class TwilioSmsProvider implements SmsProvider {
  name = "twilio";
  async sendOtp(phone: string, code: string) {
    const sid = required("TWILIO_ACCOUNT_SID");
    const token = required("TWILIO_AUTH_TOKEN");
    const from = required("TWILIO_FROM");
    const body = new URLSearchParams({
      To: phone,
      Body: `${code} is your The Bag Studio login code. It expires in 5 minutes. Do not share it.`,
      ...(from.startsWith("MG") ? { MessagingServiceSid: from } : { From: from }),
    });
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
      method: "POST",
      headers: {
        Authorization: "Basic " + Buffer.from(`${sid}:${token}`).toString("base64"),
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body,
    });
    if (!res.ok) throw new Error(`Twilio ${res.status}: ${await res.text()}`);
  }
}

class Msg91SmsProvider implements SmsProvider {
  name = "msg91";
  async sendOtp(phone: string, code: string) {
    const params = new URLSearchParams({
      template_id: required("MSG91_TEMPLATE_ID"),
      mobile: phone.replace(/^\+/, ""), // 91XXXXXXXXXX
      otp: code,
    });
    const res = await fetch(`https://control.msg91.com/api/v5/otp?${params}`, {
      method: "POST",
      headers: { authkey: process.env.MSG91_API_KEY || required("MSG91_AUTH_KEY"), "Content-Type": "application/json" },
    });
    const data = (await res.json().catch(() => ({}))) as { type?: string; message?: string };
    if (!res.ok || data.type === "error") throw new Error(`MSG91: ${data.message ?? res.status}`);
  }
}

function pick(): SmsProvider {
  switch ((process.env.SMS_PROVIDER ?? "console").toLowerCase()) {
    case "twilio":
      return new TwilioSmsProvider();
    case "msg91":
      return new Msg91SmsProvider();
    default:
      // Never pretend to send real customers' codes (D-063).
      if (isLaunched()) throw new Error("SMS_PROVIDER must be msg91 or twilio once LAUNCHED=true");
      return new ConsoleSmsProvider();
  }
}

export const sms: SmsProvider = pick();

/** When true the OTP is returned to the browser and shown on screen (testing only). */
export const otpDevMode = () => process.env.OTP_DEV_MODE === "true" && !isLaunched(); // never once launched (D-063)
