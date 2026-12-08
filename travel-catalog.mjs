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

const registry='https://www.registromuseoschile.cl/663/';
const cuncoCity='https://www.municunco.cl/informacion-turistica/';
const traiguenMuseum=registry+'w3-article-121569.html';
const cuncoMuseum=registry+'w3-article-50653.html';
const temucoMuseum=registry+'w3-article-50652.html';
destinationCatalog.push(
 {id:'cu-museo',title:'Museo Antropológico Municipal Rosa Sandoval Grandón',commune:'Cunco',sector:'Centro',category:'patrimonio',source:cuncoMuseum,address:'Santa María 12',tip:'Consulta la programación y la tarifa aplicable a tu grupo.'},
 {id:'cu-colico',title:'Lago Colico',commune:'Cunco',sector:'Lago Colico',category:'naturaleza',source:cuncoCity,tip:'Elige un acceso autorizado. El municipio sitúa el lago a 15 km de Cunco, sin indicar el tiempo de viaje.'},
 {id:'tr-museo',title:'Museo y Archivo Histórico Ricardo Tapia Bucher',commune:'Traiguén',sector:'Centro',category:'patrimonio',source:traiguenMuseum,address:'Aníbal Pinto 487',tip:'Coordina la visita por teléfono con la administración.'},
 {id:'tr-parroquia',title:'Parroquia Sagrado Corazón de Jesús',commune:'Traiguén',sector:'Centro',category:'patrimonio',source:'https://malleco.merca.cl/comuna/traiguen/',address:'Saavedra 357',tip:'Observa el exterior y respeta los oficios. Confirma si se permite la visita interior.'},
 {id:'cp-parroquia',title:'Parroquia San Felipe Neri',commune:'Lumaco',locality:'Capitán Pastene',sector:'Centro de Capitán Pastene',category:'patrimonio',source:'https://obispadotemuco.cl/decanato-de-angol/sanfelipeneri_capitanpastene/',tip:'Visita exterior frente a la plaza. Consulta al recinto antes de entrar.'},
 {id:'cp-cortesi',title:'Los Cortesi Pizza y Pasta',commune:'Lumaco',locality:'Capitán Pastene',sector:'Centro de Capitán Pastene',category:'comida',source:'https://serviciosturisticos.sernatur.cl/31013-los-cortesi-pizza-y-pasta',address:'Pedro Montt 315',tip:'Prestador inscrito en el registro turístico. Confirma carta, acceso y horario.'},
 {id:'pu-nanos',title:'The Nanos Restaurant Pucón',commune:'Pucón',sector:'Centro',category:'comida',source:'https://thenanosrestaurant.cl/wp-content/uploads/2026/02/CARTA-PUCON-14F_compressed.pdf#page=3',tip:'La carta publicada incluye lasaña de verduras. Verifica ingredientes, contaminación cruzada y vigencia con el restaurante.'}
);
destinationCatalog.push(
 {id:'cu-descanso',title:'Cabañas El Descanso de Colico',commune:'Cunco',sector:'Lago Colico',category:'alojamiento',source:'https://serviciosturisticos.sernatur.cl/49708-cabanas-el-descanso-de-colico',tip:'Consulta fechas, capacidad y precio por noche con el alojamiento.'},
 {id:'cp-nonno',title:'Cabañas Il Mio Nonno',commune:'Lumaco',locality:'Capitán Pastene',sector:'Centro de Capitán Pastene',category:'alojamiento',source:'https://serviciosturisticos.sernatur.cl/14438-cabanas-il-mio-nonno',tip:'Pide cotización para las fechas y cantidad de viajeros.'}
);
export const publishedTravelFacts={
 'tr-museo':{pages:[traiguenMuseum],registry:true,windows:[{days:[1,2,3,4],from:'11:00',to:'17:00'}],closures:['01-01','05-01','05-21','09-18','09-19','10-31','11-01','12-25'],holy:[-3,-2,-1,0],appointment:true,price:{amount:0,source:traiguenMuseum,type:'oficial',label:'Ingreso gratuito publicado'}},
 'cu-museo':{pages:[cuncoMuseum,'https://www.municunco.cl/dideco/'],registry:true,windows:[{days:[1,2,3,4],from:'09:00',to:'17:00'},{days:[5],from:'09:00',to:'16:00'}],closures:['01-01','05-01','05-21','09-18','09-19','10-31','11-01','12-25'],holy:[-3,-2,-1,0],conflict:'El registro indica ingreso gratuito. La ordenanza municipal distingue chilenos sin costo y extranjeros con 0,03 UTM. Confirma qué tarifa aplica.',tariffSource:'https://www.municunco.cl/pdfs/ordenanza%20municipal%20cunco%20II.pdf#page=9'},
 'te-regional':{pages:[temucoMuseum,'https://www.chilepatrimonios.gob.cl/ficha?doi=09RMC-515'],registry:true,windows:[{days:[2,3,4,5],from:'09:30',to:'17:30'},{days:[6],from:'11:00',to:'18:00'}],closures:['01-01','05-01','09-18','09-19','10-31','11-01','12-25'],holy:[-2,-1],price:{amount:0,source:temucoMuseum,type:'oficial',label:'Ingreso gratuito publicado'}},
 'pu-nanos':{pages:['https://thenanosrestaurant.cl/wp-content/uploads/2026/02/CARTA-PUCON-14F_compressed.pdf#page=3'],price:{amount:15950,source:'https://thenanosrestaurant.cl/wp-content/uploads/2026/02/CARTA-PUCON-14F_compressed.pdf#page=3',type:'referencial',label:'Lasaña de verduras de la carta publicada · una por persona'}},
 'pu-bambu':{pages:['https://puconchile.travel/servicios-turisticos-pucon/listing/bambu-restaurante/','https://www.welcomechile.com/pucon/c30099.html']},
 'pu-focaccia':{pages:['https://puconchile.travel/servicios-turisticos-pucon/listing/restaurante-focaccia/','https://focacciapucon.cl/landing/'],price:{amount:10450,source:'https://focacciapucon.cl/landing/',type:'referencial',label:'Risotto de setas de la carta · uno por persona'}}
};
