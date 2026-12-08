// Entries are individually documented by municipal tourism offices.
// Sector labels group candidates for planning; they do not imply an audited walking route.
const puconNature='https://puconchile.travel/actividades/atractivos-naturales/';
const puconCulture='https://puconchile.travel/puconseactiva/';
const puconFood='https://puconchile.travel/gastronomia-de-pucon/';
const temucoMap='https://destinotemuco.cl/wp-content/uploads/2023/10/Plano-Temuco.pdf#page=2';
const temucoMarket='https://destinotemuco.cl/feria-libre-anibal-pinto-landing/';
const villarricaFood='https://visitvillarrica.cl/servicios/restaurantes-en-villarrica-1517151537_1546471096/';
export const destinationCatalog=[
 ['pu-la-poza','La Poza','Pucón','Centro','naturaleza',puconNature,'Observa el humedal desde el paseo habilitado y respeta sus zonas protegidas.'],
 ['pu-artesania','Plaza de la Artesanía','Pucón','Centro','patrimonio',puconCulture,'Recorre los puestos de artesanía local. Confirma qué talleres estarán abiertos.'],
 ['pu-mercado','Mercado Central de Pucón','Pucón','Centro','patrimonio',puconCulture,'Recorre el mercado de calle Ansorena y sus puestos.'],
 ['pu-caburgua','Playa Negra de Caburgua','Pucón','Caburgua','naturaleza',puconNature,'Recorre la ribera por sectores habilitados. Confirma el acceso y las condiciones de visita.'],
 ['pu-kui','Feria Kui Kui','Pucón','Camino a Caburgua','patrimonio','https://puconchile.travel/actividades/mapuche-y-rural/','Consulta cuándo atienden los emprendimientos y pide permiso antes de fotografiar.'],
 ['pu-focaccia','Restaurante Focaccia','Pucón','Centro','comida',puconFood,'Consulta la carta, los precios del día y el horario directamente.'],
 ['pu-bambu','Bambú Restaurante','Pucón','Centro','comida',puconFood,'Consulta la carta y disponibilidad antes de ir.'],
 ['pu-cafe','Café de la P','Pucón','Centro','comida','https://puconchile.travel/servicios-turisticos-pucon/listing/cafe-de-la-p/','Alternativa de cafetería. Consulta qué opciones ofrece para almorzar.'],
 ['te-plaza','Plaza Aníbal Pinto','Temuco','Centro','patrimonio',temucoMap,'Recorre el espacio cívico central y consulta la programación de la galería municipal.'],
 ['te-regional','Museo Regional de la Araucanía','Temuco','Centro','patrimonio',temucoMap,'Consulta la programación, el horario de visita y las condiciones de entrada.'],
 ['te-cocinerias','Cocinerías de la Feria Pinto','Temuco','Estación','comida',temucoMarket,'Consulta qué puestos atienden ese día y revisa la carta antes de elegir.'],
 ['vi-mesa','La Mesa del Sur','Villarrica','Centro','comida',villarricaFood,'Comida casera según el directorio turístico. Verifica menú y precios.'],
 ['vi-mercado','Mercado Central Villarrica','Villarrica','Centro','comida',villarricaFood,'Mercado con varios locales gastronómicos. Confirma cuáles atienden ese día.'],
 ['vi-ruca','Ruca Collico del Centro Artesanal','Villarrica','Centro','patrimonio','https://www.visitvillarrica.cl/que-visitar/ruca-collico-del-centro-artesanal-1516649522_1516725157/','Consulta las condiciones de visita y si hay una degustación disponible.']
].map(([id,title,commune,sector,category,source,tip])=>({id,title,commune,sector,category,source,tip}));
