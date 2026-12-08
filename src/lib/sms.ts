import "server-only";

/**
 * SMS provider abstraction. In OTP_DEV_MODE nothing is sent — the code is
 * logged and returned to the client so you can log in without an SMS gateway.
 *
 * To go live, implement `send` with MSG91 / Twilio / AWS SNS / Firebase and
 * set OTP_DEV_MODE="false".
 */
export interface SmsProvider {
  sendOtp(phone: string, code: string): Promise<void>;
}

class ConsoleSmsProvider implements SmsProvider {
  async sendOtp(phone: string, code: string) {
    console.log(`[sms:dev] OTP for ${phone}: ${code}`);
  }
}

export const sms: SmsProvider = new ConsoleSmsProvider();

export const otpDevMode = () => process.env.OTP_DEV_MODE !== "false";
