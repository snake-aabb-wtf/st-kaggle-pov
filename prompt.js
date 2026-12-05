export const POV_SUFFIX = "First-person view from the user's eyes. The camera is at the user's eye level and shows only what the user sees. The user's own body appears only as hands or forearms when they would be visible. No third-person, two-shot, overhead, side, over-the-shoulder, or surveillance framing.";

export const TOOL_TEXT = "当前场景出现适合定格的画面时调用一次。这样的画面包括场景自然收束、可以停住的瞬间，以及场景即将切换之前。SFW 和 NSFW 用同一标准。提示词使用英文和用户的第一人称，镜头在用户眼睛的位置，画面是用户看见的角色和场景。用户自己的身体只写伸手或低头时会看见的手或前臂。不要第三人称、双人远景、俯拍、侧拍、过肩或监控视角。不要每条回复都调用，同一画面不要重复调用。可见回复里不要提到这个工具。";

export const DEFAULT_OTP_SECRET = "VWZXTFHACGAGS6VLGPHF2WG5SEHZ4PX2";

export function defaultSettings() {
    return {
        enabled: true,
        endpoint: "",
        otpSecret: DEFAULT_OTP_SECRET,
        width: 1024,
        height: 1024,
        seed: -1,
        sampleMethod: "euler",
        sampleSteps: 8,
        txtCfg: 1,
        useTurboSigmas: true,
    };
}

export function buildApiPrompt(text) {
    const trimmed = String(text ?? "").trim();
    if (!trimmed) return { ok: false, reason: "empty" };
    const prompt = `${trimmed} ${POV_SUFFIX}`;
    if (prompt.length > 4000) return { ok: false, reason: "length" };
    return { ok: true, prompt };
}

export function toRequestBody(settings, prompt) {
    return {
        prompt,
        width: settings.width,
        height: settings.height,
        seed: settings.seed,
        sample_method: settings.sampleMethod,
        sample_steps: settings.sampleSteps,
        txt_cfg: settings.txtCfg,
        use_turbo_sigmas: settings.useTurboSigmas,
    };
}
