import {
    addOneMessage,
    extension_prompt_roles,
    extension_prompt_types,
    saveChatConditional,
    saveSettingsDebounced,
    setExtensionPrompt,
} from "../../../../script.js";
import { extension_settings, getContext } from "../../../extensions.js";
import { ToolManager } from "../../../tool-calling.js";
import { saveBase64AsFile } from "../../../utils.js";
import { applyEnabled, buildImageMessage, currentChatKey, samplingControls } from "./binding.js";
import { generateStill } from "./client.js";
import { defaultSettings } from "./prompt.js";
import { totp } from "./totp.js";

const KEY = "st-kaggle-pov";
const busyChats = new Set();

function readSettings() {
    const stored = extension_settings[KEY];
    const defaults = defaultSettings();
    const settings = { ...defaults, ...(stored && typeof stored === "object" ? stored : {}) };
    if (!String(settings.otpSecret ?? "").trim() || String(settings.otpSecret).trim() === "REPLACE_ME") {
        settings.otpSecret = defaults.otpSecret;
    }
    extension_settings[KEY] = settings;
    return settings;
}

async function postJson(url, body, otp) {
    const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-ST-OTP": otp },
        body: JSON.stringify(body),
    });
    return { status: response.status, json: await response.json().catch(() => ({})) };
}

async function getJson(url, otp) {
    const response = await fetch(url, { headers: { "X-ST-OTP": otp } });
    return { status: response.status, json: await response.json().catch(() => ({})) };
}

async function showUserPov(parameters) {
    const chatKey = currentChatKey(getContext());
    const result = await generateStill({
        settings: readSettings(),
        prompt: parameters?.prompt ?? "",
        now: () => Date.now(),
        sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
        totp,
        post: postJson,
        get: getJson,
        isBusy: () => busyChats.has(chatKey),
        setBusy(value) {
            if (value) busyChats.add(chatKey);
            else busyChats.delete(chatKey);
        },
        sameChat: () => currentChatKey(getContext()) === chatKey,
        async insertImage(imageBase64) {
            const live = getContext();
            if (currentChatKey(live) !== chatKey) return;
            const fileUrl = await saveBase64AsFile(imageBase64, live.name2, `pov_${Date.now()}`, "png");
            const message = buildImageMessage(live.name2, fileUrl);
            message.send_date = new Date().toISOString();
            live.chat.push(message);
            addOneMessage(message);
            await saveChatConditional();
        },
    });
    if (!result.ok) globalThis.toastr.error(result.toast);
    return result.toolResult;
}

function install(settings) {
    applyEnabled(settings.enabled, {
        action: showUserPov,
        setExtensionPrompt(key, value, position, depth, scan, role) {
            setExtensionPrompt(
                key,
                value,
                extension_prompt_types.IN_PROMPT,
                depth,
                scan,
                extension_prompt_roles.SYSTEM,
            );
        },
        register(tool) {
            ToolManager.registerFunctionTool(tool);
        },
    });
}

function integerOr(text, fallback) {
    const value = Number.parseInt(text, 10);
    return Number.isNaN(value) ? fallback : value;
}

function numberOr(text, fallback) {
    const value = Number.parseFloat(text);
    return Number.isNaN(value) ? fallback : value;
}

jQuery(async () => {
    const html = await (await fetch(new URL("./settings.html", import.meta.url))).text();
    $("#extensions_settings2").append(html);
    const settings = readSettings();
    const enabled = document.getElementById("st_kaggle_pov_enabled");
    const endpoint = document.getElementById("st_kaggle_pov_endpoint");
    const secret = document.getElementById("st_kaggle_pov_secret");
    const width = document.getElementById("st_kaggle_pov_width");
    const height = document.getElementById("st_kaggle_pov_height");
    const seed = document.getElementById("st_kaggle_pov_seed");
    const method = document.getElementById("st_kaggle_pov_sample_method");
    const steps = document.getElementById("st_kaggle_pov_sample_steps");
    const cfg = document.getElementById("st_kaggle_pov_txt_cfg");
    const turbo = document.getElementById("st_kaggle_pov_turbo");
    const listed = await fetch(new URL("./sampler_methods.json", import.meta.url));
    for (const name of await listed.json()) {
        const option = document.createElement("option");
        option.value = name;
        option.textContent = name;
        method.append(option);
    }
    enabled.checked = settings.enabled;
    endpoint.value = settings.endpoint;
    secret.value = settings.otpSecret;
    width.value = String(settings.width);
    height.value = String(settings.height);
    seed.value = String(settings.seed);
    method.value = settings.sampleMethod;
    steps.value = String(settings.sampleSteps);
    cfg.value = String(settings.txtCfg);
    turbo.checked = settings.useTurboSigmas;

    const lockSamplers = () => {
        const flags = samplingControls(settings.useTurboSigmas);
        method.disabled = !flags.sampleMethod;
        steps.disabled = !flags.sampleSteps;
    };
    const persist = () => {
        settings.enabled = enabled.checked;
        settings.endpoint = endpoint.value;
        settings.otpSecret = secret.value;
        settings.width = integerOr(width.value, settings.width);
        settings.height = integerOr(height.value, settings.height);
        settings.seed = integerOr(seed.value, settings.seed);
        settings.sampleMethod = method.value;
        settings.sampleSteps = integerOr(steps.value, settings.sampleSteps);
        settings.txtCfg = numberOr(cfg.value, settings.txtCfg);
        settings.useTurboSigmas = turbo.checked;
        saveSettingsDebounced();
        install(settings);
        lockSamplers();
    };
    for (const input of [endpoint, secret, width, height, seed, method, steps, cfg]) {
        input.addEventListener("input", persist);
    }
    enabled.addEventListener("change", persist);
    turbo.addEventListener("change", persist);
    lockSamplers();
    install(settings);
});
