import type { WorkSite } from "@/types";

export type RootStackParamList = {
  Login: undefined;
  Home: undefined;
  ClockIn: { siteId: WorkSite["id"] };
  History: undefined;
  AcceptInvite: { token: string };
};
