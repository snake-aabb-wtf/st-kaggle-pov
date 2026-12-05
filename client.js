import { buildApiPrompt, toRequestBody } from "./prompt.js";

const UNCONFIGURED = {
    ok: false,
    toast: "先填好地址和 2FA 种子",
    toolResult: "生图未配置。继续文本，不要声称有图。",
};
const BUSY = {
    ok: false,
    toast: "上一张还在生成",
    toolResult: "上一张还在生成。不要再描述一张图，继续场景。",
};
const UNREACHABLE = {
    ok: false,
    toast: "服务连不上，把地址改成这次笔记打印的地址",
    toolResult: "服务不可达。不要声称有图，继续场景。",
};
const AUTH = {
    ok: false,
    toast: "核对两边的种子，并看系统时间是否差太多",
    toolResult: "鉴权被拒绝。不要声称有图，继续场景。",
};
const PARAMS = {
    ok: false,
    toast: "出图参数不被接受：prompt",
    toolResult: "参数无效。不要声称有图，继续场景。",
};
const LOST = {
    ok: false,
    toast: "任务丢了，多半是笔记重启了",
    toolResult: "任务丢失。不要声称有图，继续场景。",
};
const FAILED_TOOL = "出图失败。不要声称有图，继续场景。";
const TIMEOUT = {
    ok: false,
    toast: "这一张超时了",
    toolResult: "出图超时。不要声称有图，继续场景。",
};
const SUCCESS_TOOL = "用户视角的静帧已经展示，继续场景，不要描述这个图片文件。";
const CHAT_MOVED = {
    ok: false,
    toast: "聊天已经换了，这张图没有插入",
    toolResult: "静帧没有插入当前聊天。不要声称用户看见了这张图，继续场景。",
};

function configured(settings) {
    const endpoint = String(settings.endpoint ?? "").trim().replace(/\/+$/g, "");
    const secret = String(settings.otpSecret ?? "").trim();
    if (settings.enabled === false || !endpoint || !secret || secret === "REPLACE_ME") return null;
    return { endpoint, secret };
}

export async function generateStill(deps) {
    const ready = configured(deps.settings ?? {});
    if (!ready) return UNCONFIGURED;
    if (deps.isBusy()) return BUSY;
    const built = buildApiPrompt(deps.prompt);
    if (!built.ok) return PARAMS;
    const url = `${ready.endpoint}/v1/images`;
    const body = toRequestBody(deps.settings, built.prompt);
    const started = deps.now();
    deps.setBusy(true);
    try {
        const accepted = await postJob(deps, ready.secret, url, body);
        if (accepted.ok === false) return accepted;
        return await pollJob(deps, ready.secret, `${url}/${accepted.id}`, started);
    } finally {
        deps.setBusy(false);
    }
}

async function oneTimeCode(deps, secret) {
    try {
        return { code: await deps.totp(secret, Math.floor(deps.now() / 1000)) };
    } catch {
        return AUTH;
    }
}

async function postJob(deps, secret, url, body) {
    for (let attempt = 0; attempt < 4; attempt++) {
        const code = await oneTimeCode(deps, secret);
        if (!("code" in code)) return code;
        let response;
        try {
            response = await deps.post(url, body, code.code);
        } catch {
            if (attempt === 3) return UNREACHABLE;
            await deps.sleep(2000);
            continue;
        }
        if (response.status === 202 && response.json?.id) return response.json;
        if (response.status === 401) return AUTH;
        if (response.status === 400) {
            return {
                ok: false,
                toast: `出图参数不被接受：${response.json?.message ?? ""}`,
                toolResult: "参数无效。不要声称有图，继续场景。",
            };
        }
        return { ok: false, toast: "出图失败：http", toolResult: FAILED_TOOL };
    }
    return UNREACHABLE;
}

async function pollJob(deps, secret, url, started) {
    let misses = 0;
    while (deps.now() - started <= 1_800_000) {
        const code = await oneTimeCode(deps, secret);
        if (!("code" in code)) return code;
        let response;
        try {
            response = await deps.get(url, code.code);
        } catch {
            misses += 1;
            if (misses >= 4) return UNREACHABLE;
            await deps.sleep(2000);
            continue;
        }
        misses = 0;
        if (response.status === 404) return LOST;
        if (response.status !== 200) return { ok: false, toast: "出图失败：http", toolResult: FAILED_TOOL };
        const status = response.json?.status;
        if (status === "completed") {
            const imageBase64 = response.json.image_base64;
            if (typeof deps.sameChat === "function" && !deps.sameChat()) return CHAT_MOVED;
            try {
                await deps.insertImage(imageBase64);
            } catch {
                return { ok: false, toast: "出图失败：save failed", toolResult: FAILED_TOOL };
            }
            return { ok: true, imageBase64, toolResult: SUCCESS_TOOL };
        }
        if (status === "failed") {
            return {
                ok: false,
                toast: `出图失败：${response.json?.error ?? ""}`,
                toolResult: FAILED_TOOL,
            };
        }
        await deps.sleep(2000);
    }
    return TIMEOUT;
}
