// The four focus areas on the About page. `about` is the About page's full text, shown on each area's own page;
// `description` is a one-line version for the homepage and the Our work page, and `short` a tagline for the menu. "Our work" groups projects under them by each project's Topic field,
// so editors move a project to another area by changing its topic in the admin.
export const focusAreas = [
 {slug:'public-accountability',about:"We organize, rally and leverage public opinion around governance issues at the national level with a key interest in amplifying nuanced and marginalized voices. To ground our advocacy in evidence, we pair public mobilization with investigative civic activism and public policy analysis.",short:'Governance, public money and rights',name:'Public Accountability',icon:'scales',
  description:'We rally public opinion on national governance, backed by investigations and policy analysis.',
  topics:['public-accountability','corporate-accountability','economic-social-cultural-rights']},
 {slug:'climate-justice',about:"We close the gap between Uganda’s international climate commitments and their local implementation through evidence driven civic advocacy. Grounded in grassroots air quality monitoring, university research corroboration, and public health awareness, we equip citizens and institutions with the data needed to demand cleaner air, a just energy transition and protection from the effects of environmental degradation. We also carry these local realities into global policy spaces, championing clean-air accountability and community rooted climate solutions at relevant international forums.",short:'Clean air and climate commitments',name:'Climate Justice & Energy Transition',icon:'leaf',
  description:'We use grassroots air quality data to hold Uganda to its climate commitments, at home and in global forums.',
  topics:['air-quality','climate-environment']},
 {slug:'civic-education',about:"Meaningful civic engagement requires knowledge, skills, and the space to create. At Public Square, we invest in Uganda’s youth by building civic literacy and creative confidence. We support young people to produce books, music, and other forms of art to drive positive change. To scale this impact, we have an ongoing process building a dedicated physical hub featuring libraries, civic learning spaces, and recording studios.",short:'Young people in public debate',name:'Civic Education',icon:'book',
  description:'We build young Ugandans’ civic literacy and help them create books, music and art for change.',
  topics:['political-civil-rights','sunday-chat','editorial']},
 {slug:'entrepreneurship',about:"The Public Square brings together a community of startup founders, business, thought leaders, and investors to leverage networks and build synergies that create an enabling environment for business success.",short:'Founders, business and investment',name:'Entrepreneurship & Innovation',icon:'bulb',
  description:'We bring founders, business leaders and investors together to help new businesses succeed.',
  topics:[]}
];

// A project whose topic no area claims is listed under civic education rather than left out.
export const focusAreaOf = topic => focusAreas.find(area=>area.topics.includes(topic)) || focusAreas[2];

// Each area has its own page listing only its projects, e.g. /work-civic-education. The menu's "Our work" items open these.
export const areaPage = area => 'work-' + area.slug;
export const areaPages = focusAreas.map(areaPage);

// The Air quality page lists the air quality projects; the top menu's Air quality dropdown links to it.
// Generated pages have no file in content/.
export const airQualityPage = 'air-quality';
export const generatedPages = [...areaPages, airQualityPage];
