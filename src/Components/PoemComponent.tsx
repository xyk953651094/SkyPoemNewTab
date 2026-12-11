import React, {useEffect, useRef, useState} from "react";
import {Flex, Input, message, Space, Tag} from "antd";
import {EditOutlined, ReloadOutlined, StopOutlined} from "@ant-design/icons";
import {ThemeInterface, PreferenceInterface} from "../TypeScripts/PublicInterface";
import {setTheme, createThemedMessage, truncateText} from "../TypeScripts/PublicFunctions";
import {getExtensionStorage, setExtensionStorage} from "../TypeScripts/StorageFunctions";
import {poemSwitchingInterval} from "../TypeScripts/PublicConstants";
import {httpRequest} from "../TypeScripts/RequestFunctions";
import {FillButton, HoverButton} from "./PublicComponents/PublicButton";
import {PublicModal} from "./PublicComponents/PublicModal";

const poemMaxSize = 50;
const manualRefreshCooldown = 5 * 60 * 1000;
const STORAGE_KEY_JINRISHICI_TOKEN = "jinrishiciToken";

interface PoemComponentProps {
    theme: ThemeInterface;
    preference: PreferenceInterface;
    getTheme: (value: any) => void;
    storageLoaded: boolean;
}

// 解析诗词 API 返回数据（兼容 jinrishici 库格式和 v1 API 直接格式）
function normalizePoemData(raw: any) {
    if (raw?.data) {
        return {
            content: raw.data.content,
            author: raw.data.origin?.author ?? "",
            title: raw.data.origin?.title ?? "",
            dynasty: raw.data.origin?.dynasty || "",
        };
    }
    return {
        content: raw.content,
        author: raw.author,
        title: raw.origin?.title ?? (typeof raw.origin === "string" ? raw.origin : ""),
        dynasty: "",
    };
}

function PoemComponent(props: PoemComponentProps) {
    const {theme, preference, getTheme, storageLoaded} = props;

    const [displayModal, setDisplayModal] = useState(false);
    const [poemContent, setPoemContent] = useState("守得云开见月明。");
    const [poemAuthor, setPoemAuthor] = useState("施耐庵 · <水浒传>");
    const [matchTags, setMatchTags] = useState<string[]>([]);
    const [customPoem, setCustomPoem] = useState(false);
    const [customContentInputValue, setCustomContentInputValue] = useState("");
    const [customAuthorInputValue, setCustomAuthorInputValue] = useState("");

    const themedMessage = createThemedMessage(theme, preference.fontFamily, message);

    // 设置诗词内容
    function applyPoem(raw: any) {
        const poem = normalizePoemData(raw);

        const content = truncateText(poem.content, poemMaxSize);
        const titleFormatted = poem.title.replace(/\s*·\s*/g, " · ");
        const authorText = poem.dynasty
            ? `${poem.dynasty} · ${poem.author} · <${titleFormatted}>`
            : `${poem.author} · <${titleFormatted}>`;

        setPoemContent(content);
        setPoemAuthor(truncateText(authorText, poemMaxSize));
        if (preference.poemSource === "smart") {
            setMatchTags(raw?.data?.matchTags?.length > 0 ? raw.data.matchTags : []);
        } else {
            setMatchTags(raw?.category ? raw.category.split("-").filter(Boolean) : []);
        }
    }

    // 防止连点：请求进行中忽略新的请求（用 ref 避免极快双击的状态竞态）
    const fetchingRef = useRef(false);

    // 获取今日诗词 API Token（首次获取后永久缓存）
    async function getJinrishiciToken(): Promise<string> {
        const [storedToken] = await getExtensionStorage([STORAGE_KEY_JINRISHICI_TOKEN]);
        if (storedToken) return storedToken;

        const tokenResult = await httpRequest("https://v2.jinrishici.com/token");
        const token: string = tokenResult.data;
        await setExtensionStorage(STORAGE_KEY_JINRISHICI_TOKEN, token);
        return token;
    }

    // 应用本首诗词配套的主题色：自定颜色优先，否则随机取色并持久化
    function applyPoemTheme() {
        if (preference.customTheme) {
            getTheme(preference.customTheme);
            return;
        }
        const randomTheme = setTheme();
        getTheme(randomTheme);
        setExtensionStorage("theme", {
            primaryColor: randomTheme.primaryColor,
            secondaryColor: randomTheme.secondaryColor,
            svgColors: randomTheme.svgColors
        });
    }

    // 从 API 获取诗词（根据 poemSource 选择智能/预设接口）
    async function fetchPoem() {
        if (fetchingRef.current) return;
        fetchingRef.current = true;

        try {
            let result;
            if (preference.poemSource === "smart") {
                const token = await getJinrishiciToken();
                result = await httpRequest("https://v2.jinrishici.com/sentence", {
                    headers: {"X-User-Token": token}
                });
            } else {
                result = await httpRequest(`https://v1.jinrishici.com/${preference.poemTopic}`);
            }

            await setExtensionStorage("lastPoemRequestTime", Date.now());
            await setExtensionStorage("lastPoem", result);
            // 记录这条缓存出自哪个来源与主题，偏好切换后据此判定缓存失效
            await setExtensionStorage("lastPoemRequestQuery", {
                poemSource: preference.poemSource,
                poemTopic: preference.poemTopic
            });

            applyPoemTheme();
            applyPoem(result);
        } catch {
            const [lastPoem] = await getExtensionStorage(["lastPoem"]);
            if (lastPoem) {
                applyPoem(lastPoem);
            } else {
                themedMessage.error("获取诗词失败");
            }
        } finally {
            fetchingRef.current = false;
        }
    }

    // Modal 事件
    function handleModalOk() {
        if (customContentInputValue.length > 0 && customAuthorInputValue.length > 0) {
            setDisplayModal(false);
            setCustomPoem(true);
            setPoemContent(customContentInputValue);
            setPoemAuthor(customAuthorInputValue);
            setMatchTags([]);
            setExtensionStorage("customPoem", true);
            setExtensionStorage("customPoemContent", customContentInputValue);
            setExtensionStorage("customPoemAuthor", customAuthorInputValue);
            themedMessage.success("已使用自定诗词");
        } else {
            themedMessage.error("表单不能为空");
        }
    }

    function handleModalCancel() {
        setDisplayModal(false);
    }

    // 清空自定诗词（状态、存储与输入框一并重置）
    function clearCustomPoem() {
        setCustomPoem(false);
        setCustomContentInputValue("");
        setCustomAuthorInputValue("");
        setExtensionStorage("customPoem", false);
        setExtensionStorage("customPoemContent", "");
        setExtensionStorage("customPoemAuthor", "");
    }

    function handleDisableCustomPoem() {
        setDisplayModal(false);
        clearCustomPoem();
        themedMessage.success("已关闭自定诗词，将刷新诗词");

        setTimeout(() => {
            fetchPoem();
        }, 500);
    }

    useEffect(() => {
        // 偏好与主题尚未从存储恢复完就跑，闭包里的 customTheme/poemTopic 还是默认值
        if (!storageLoaded) return;

        async function init() {
            // 加载自定诗词
            const [customPoemStorage] = await getExtensionStorage(["customPoem"]);
            if (customPoemStorage) {
                setCustomPoem(true);
                applyPoemTheme();
                const [customContent, customAuthor] = await getExtensionStorage(["customPoemContent", "customPoemAuthor"]);
                if (customContent && customAuthor) {
                    setPoemContent(customContent);
                    setPoemAuthor(customAuthor);
                    setCustomContentInputValue(customContent);
                    setCustomAuthorInputValue(customAuthor);
                }
            } else {
                // 防抖节流：检查上次请求时间，以及缓存是否出自当前偏好选中的来源与主题
                const [lastRequestTime, lastRequestQuery] = await getExtensionStorage(["lastPoemRequestTime", "lastPoemRequestQuery"]);
                const now = Date.now();
                const cacheMatchesPreference = lastRequestQuery
                    && lastRequestQuery.poemSource === preference.poemSource
                    && lastRequestQuery.poemTopic === preference.poemTopic;

                if (lastRequestTime === undefined || lastRequestTime === null || now - lastRequestTime > poemSwitchingInterval || !cacheMatchesPreference) {
                    await fetchPoem();
                } else {
                    const [lastPoem] = await getExtensionStorage(["lastPoem"]);
                    if (lastPoem) {
                        applyPoem(lastPoem);
                    } else {
                        await fetchPoem();
                    }
                }
            }
        }

        init();
    }, [preference.poemTopic, preference.poemSource, storageLoaded]);

    return (
        <>
            <Flex vertical align="center" gap={8}>
                {matchTags.length > 0 && (
                    <Flex gap={4} wrap="wrap" justify="center">
                        {matchTags.map((tag, index) => (
                            <Tag key={index} style={{
                                color: theme.secondaryColor,
                                borderColor: theme.secondaryColor,
                                backgroundColor: "transparent",
                                fontSize: "clamp(12px, 0.8vw, 18px)"
                            }}>
                                {tag}
                            </Tag>
                        ))}
                    </Flex>
                )}
                <FillButton theme={theme} fontSize="clamp(26px, 2.3vw, 48px)" onClick={() => {
                    navigator.clipboard.writeText(poemContent).then(() => themedMessage.success("已复制到剪贴板"));
                }}>
                    {poemContent}
                </FillButton>
                <FillButton theme={theme} fontSize="clamp(18px, 1.5vw, 32px)" onClick={() => {
                    navigator.clipboard.writeText(poemAuthor).then(() => themedMessage.success("已复制到剪贴板"));
                }}>
                    {poemAuthor}
                </FillButton>
                <Flex gap={8}>
                    <FillButton theme={theme} icon={<ReloadOutlined />} onClick={async () => {
                        // 冷却检查：防止频繁请求导致 API 降低诗词质量
                        const [lastRequestTime] = await getExtensionStorage(["lastPoemRequestTime"]);
                        if (lastRequestTime && Date.now() - lastRequestTime < manualRefreshCooldown) {
                            themedMessage.error("操作太频繁，请 5 分钟后再试");
                            return;
                        }
                        // 启用自定诗词时点"换一首"视为放弃自定诗词，先清空再请求随机诗词
                        if (customPoem) {
                            clearCustomPoem();
                            themedMessage.success("已关闭自定诗词");
                        }
                        fetchPoem();
                    }}>
                        {"换一首"}
                    </FillButton>
                    <FillButton theme={theme} icon={<EditOutlined />} onClick={() => setDisplayModal(true)}>
                        {"自定义"}
                    </FillButton>
                </Flex>
            </Flex>

            <PublicModal
                theme={theme}
                open={displayModal}
                titleText="自定诗词"
                titleIcon={<EditOutlined style={{color: theme.secondaryFontColor}}/>}
                onOk={handleModalOk}
                onCancel={handleModalCancel}
            >
                <Space orientation="vertical" style={{width: "100%"}}>
                        <Input
                            placeholder="守得云开见月明"
                            value={customContentInputValue}
                            onChange={(e) => setCustomContentInputValue(e.target.value)}
                            maxLength={30}
                            showCount
                            allowClear
                            size={"large"}
                        />
                        <Input
                            placeholder="施耐庵 · <水浒传>"
                            value={customAuthorInputValue}
                            onChange={(e) => setCustomAuthorInputValue(e.target.value)}
                            maxLength={30}
                            showCount
                            allowClear
                            size={"large"}
                        />
                    {customPoem && (
                        <Flex justify="center">
                            <HoverButton theme={theme} icon={<StopOutlined/>} onClick={handleDisableCustomPoem}>
                                {"关闭自定诗词"}
                            </HoverButton>
                        </Flex>
                    )}
                </Space>
            </PublicModal>
        </>
    );
}

export default React.memo(PoemComponent);
