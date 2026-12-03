/**
 * BringAs platform identity. BringAs is the platform; Ship Owners (Royal Caribbean Group,
 * COSCO Shipping, ...) are clients inside it and keep their own names and logos.
 * Colours are taken from the official BringAs.tech logo (public/images/brand/bringas-logo.png).
 */
export const BRAND = {
  name: "BringAs",
  appName: "Crewing Management System",
  tagline: "Crewing & Maritime Management Solution",
  logo: "/images/brand/bringas-logo.png", // full logo (mark + wordmark), for light backgrounds
  mark: "/images/brand/bringas-mark.png", // "BA" mark only, for compact headers
  colors: {
    primary: "#17803A", // BringAs Green: buttons, active states, icons
    primaryHover: "#0F6A2F",
    dark: "#0B5A33", // header
    darker: "#073F23",
    light: "#7CC62A", // accent
    soft: "#EAF5EC", // active menu background
    navy: "#17243A" // text
  }
};

/** CSS variables consumed by the existing `brand-primary` / `brand-secondary` utilities. */
export const BRAND_VARS = {
  "--brand-primary": BRAND.colors.primary,
  "--brand-secondary": BRAND.colors.light
};
