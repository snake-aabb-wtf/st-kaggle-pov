import { TOOL_TEXT } from "./prompt.js";

export function toolRegistration({ enabled, action }) {
    return {
        name: "show_user_pov",
        displayName: "Show user POV",
        description: TOOL_TEXT,
        parameters: {
            type: "object",
            properties: {
                prompt: { type: "string" },
            },
            required: ["prompt"],
        },
        action,
        stealth: false,
        shouldRegister() {
            return enabled();
        },
    };
}

export function applyEnabled(enabled, host) {
    host.setExtensionPrompt("st_kaggle_pov", enabled ? TOOL_TEXT : "", 0, 0, false, 0);
    host.register(toolRegistration({ enabled: () => enabled, action: host.action }));
}

export function currentChatKey(context) {
    const chatId = context?.chatId;
    if (chatId !== undefined && chatId !== null && chatId !== "") return String(chatId);
    if (context?.characterId !== undefined && context?.characterId !== null && context.characterId !== "") {
        return String(context.characterId);
    }
    return "default";
}

export function buildImageMessage(name, fileUrl) {
    return {
        name,
        is_user: false,
        is_system: false,
        mes: "",
        extra: {
            image: fileUrl,
            inline_image: true,
            media: [{ url: fileUrl, type: "image", title: "", source: "api" }],
        },
    };
}

export function samplingControls(useTurbo) {
    if (useTurbo) return { sampleMethod: false, sampleSteps: false };
    return { sampleMethod: true, sampleSteps: true };
}
