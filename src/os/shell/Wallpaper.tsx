/*
 * The desktop wallpaper, "Candle Row": a night trading district whose towers are candlesticks.
 * The SVG is put into the page as markup, so shell.css can style its classes.
 * It is decoration: hidden from assistive technology and never in the way of the pointer.
 * It is still unless the visitor allows motion. See the wallpaper rules in shell.css.
 */
import wallpaper from './wallpaper.svg?raw';

const markup = { __html: wallpaper };

export function Wallpaper() {
  return <div className="os-wallpaper" aria-hidden="true" dangerouslySetInnerHTML={markup} />;
}
