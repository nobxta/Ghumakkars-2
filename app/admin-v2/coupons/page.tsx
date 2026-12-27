'use client';

import CouponStudio from '@/app/admin/coupons/page';

/** The same Coupon Studio as the classic admin. v2.css gives it the V2 colours through .v2-coupons. */
export default function CouponsV2() {
  return <div className="v2-coupons v2-pane v2-pad"><CouponStudio /></div>;
}
