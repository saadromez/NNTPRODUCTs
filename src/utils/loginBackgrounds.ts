import bg1 from '../assets/nnt-login-bg.jpg';
import bg2 from '../assets/nnt-login-bg-2.jpg';
import bg3 from '../assets/nnt-login-bg-3.jpg';

export type LoginBgId = 'bg1' | 'bg2' | 'bg3';

export interface LoginBgOption {
  id: LoginBgId;
  label: string;
  description: string;
  src: string;
  isDark: boolean;
}

export const LOGIN_BACKGROUNDS: LoginBgOption[] = [
  {
    id: 'bg1',
    label: 'Fresh Light',
    description: 'White & green wave with checkout counter',
    src: bg1,
    isDark: false,
  },
  {
    id: 'bg2',
    label: 'Dark Forest',
    description: 'Deep emerald & gold luxury wave',
    src: bg2,
    isDark: true,
  },
  {
    id: 'bg3',
    label: 'Soft Store',
    description: 'Flowing green ribbons with supermarket view',
    src: bg3,
    isDark: false,
  },
];

export const LOGIN_BG_STORAGE_KEY = 'nnt_login_background';

export function getLoginBackground(id?: string | null): LoginBgOption {
  return LOGIN_BACKGROUNDS.find(b => b.id === id) || LOGIN_BACKGROUNDS[0];
}
