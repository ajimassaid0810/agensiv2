"use client";

import { BrandHeaderBar, BrandIdentity, UserMenu } from "@/components/brand/BrandHeader";

/** Main Menu (Ship Owner Selection) header with BringAs branding. */
export default function PortalHeader({ user }) {
  return (
    <div className="sticky top-0 z-20">
      <BrandHeaderBar>
        <BrandIdentity />
        <UserMenu user={user} />
      </BrandHeaderBar>
    </div>
  );
}
