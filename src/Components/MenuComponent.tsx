import React, {useRef, useState} from "react";
import {Button, Drawer, message, Row, Space, Tooltip} from "antd";
import {MenuFoldOutlined, StarOutlined, ToTopOutlined} from "@ant-design/icons";
import {browserType} from "../TypeScripts/PublicConstants";
import {createThemedMessage} from "../TypeScripts/PublicFunctions";
import MenuInfoComponent from "./MenuComponents/MenuInfoComponent";
import MenuPreferenceComponent from "./MenuComponents/MenuPreferenceComponent";
import {PreferenceInterface, ThemeInterface} from "../TypeScripts/PublicInterface";
import {HoverButton} from "./PublicComponents/PublicButton";

interface MenuComponentProps {
    theme: ThemeInterface;
    preference: PreferenceInterface;
    getPreference: React.Dispatch<React.SetStateAction<PreferenceInterface>>;
}

const storeLinks: Record<string, string> = {
    "Chrome": "https://chromewebstore.google.com/detail/jmejjocoghljngodoihgmcdcddnffmlh",
    "Edge": "https://microsoftedge.microsoft.com/addons/detail/ggjinglegagmholbclbkomkgkijicdie",
    "Firefox": "https://addons.mozilla.org/zh-CN/firefox/addon/云开诗词新标签页",
};

function MenuComponent(props: MenuComponentProps) {
    const [displayDrawer, setDisplayDrawer] = useState<boolean>(false);
    const drawerContentRef = useRef<HTMLDivElement>(null);
    const themedMessage = createThemedMessage(props.theme, props.preference.fontFamily, message);
    
    const buttonStyle = {
        backgroundColor: props.theme.secondaryColor,
        color: props.theme.secondaryFontColor,
    };
    
    const drawerStyles = {
        mask: {backdropFilter: "blur(10px)", WebkitBackdropFilter: "blur(10px)"},
        header: {color: props.theme.secondaryFontColor, borderBottomColor: props.theme.secondaryFontColor},
        section: {backgroundColor: props.theme.secondaryColor},
        footer: {
            backgroundColor: props.theme.secondaryColor,
            borderTopColor: props.theme.secondaryFontColor,
            textAlign: "center" as const,
        },
    };
    
    function showDrawerBtnOnClick() {
        setDisplayDrawer(true);
    }
    
    function drawerOnClose() {
        setDisplayDrawer(false);
    }
    
    function scrollToTop() {
        drawerContentRef.current?.scrollIntoView({behavior: "smooth"});
    }
    
    // Safari 等没有对应商店时给个指引，否则点了毫无反应
    function ratingBtnOnClick() {
        const url = storeLinks[browserType];
        if (url) {
            window.open(url, "_blank");
        } else {
            themedMessage.info("当前浏览器没有可用的扩展商店，请在商店中搜索「云开诗词新标签页」评价");
        }
    }
    
    return (
        <>
            <Tooltip title={"菜单栏"} placement={"bottom"} color={props.theme.secondaryColor} styles={{
                container: {color: props.theme.secondaryFontColor},
            }}>
                <Button icon={<MenuFoldOutlined/>} size={"large"} type={"primary"} className={"floatingButton"}
                        onClick={showDrawerBtnOnClick}
                        style={buttonStyle}
                />
            </Tooltip>
            <Drawer
                size={420}
                placement={"right"}
                onClose={drawerOnClose}
                open={displayDrawer}
                closeIcon={false}
                styles={drawerStyles}
                title={"菜单栏"}
                footer={
                    <HoverButton theme={props.theme} icon={<StarOutlined/>} onClick={ratingBtnOnClick}>
                        {"觉得好用？给个五星好评吧"}
                    </HoverButton>
                }
            >
                <Space orientation={"vertical"} size={"large"} ref={drawerContentRef} style={{width: "100%"}}>
                    <MenuPreferenceComponent
                        theme={props.theme}
                        preference={props.preference}
                        getPreference={props.getPreference}/>
                    <MenuInfoComponent theme={props.theme}/>
                    <Row justify={"center"}>
                        <HoverButton theme={props.theme} icon={<ToTopOutlined/>} onClick={scrollToTop}>
                            {"回到顶部"}
                        </HoverButton>
                    </Row>
                </Space>
            </Drawer>
        </>
    );
}

export default React.memo(MenuComponent);