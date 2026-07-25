import { useStore } from '../store';
import { LIGHT, DARK } from '../../theme/themes';

export function useThemeColors() {
  const themePref = useStore(s => s.themePref);
  return themePref === 'dark' ? DARK : LIGHT;
}
