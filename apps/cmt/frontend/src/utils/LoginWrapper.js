"use client";

import DevLoginPage from "../pages/DevLoginPage.jsx";
import ShibbLoginPage from '../pages/ShibbLoginPage.jsx';

/**
 * A wrapper component that conditionally renders the correct login system
 */
export default function LoginWrapper(props) {
  const {loginMode = process.env.REACT_APP_LOGIN_MODE || "dev"} = props
  if (loginMode === "shibb"){
    return <ShibbLoginPage {...props} />;
  }
  return <DevLoginPage {...props} />;
}
