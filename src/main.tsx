import React from 'react';
import ReactDOM from 'react-dom/client';
import {BrowserRouter} from 'react-router-dom';
import App from './App';
import {TitleBar} from './components/TitleBar';
import './styles.css';
// 桌面客户端：页面自己画标题栏（后退 / 前进 / 刷新 + 窗口标题），按平台给红绿灯 / 窗口按钮留位置（见 styles.css 的 html.is-desktop）。
const desktopPlatform=(window as unknown as {cubemanageDesktop?:{platform?:string}}).cubemanageDesktop?.platform;
if(desktopPlatform)document.documentElement.classList.add('is-desktop','desktop-'+desktopPlatform);
ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode>{desktopPlatform?<><TitleBar/><div className="desktop-scroll"><BrowserRouter><App/></BrowserRouter></div></>:<BrowserRouter><App/></BrowserRouter>}</React.StrictMode>);
