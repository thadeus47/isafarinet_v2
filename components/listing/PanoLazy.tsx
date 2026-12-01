"use client";
import dynamic from "next/dynamic";

// three.js only loads for listings that have a panorama.
export default dynamic(() => import("./Pano"), { ssr: false, loading: () => <div className="pano__view is-loading" /> });
