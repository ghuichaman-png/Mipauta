// Los modos sin cámara no descargan el seguimiento del cuerpo.
const modo = new URLSearchParams(location.search).get('modo');
import(modo === 'demo' || modo === 'guia' ? './guia.js' : './app.js');
