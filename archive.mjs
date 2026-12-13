import {liveSite,listingSettings,sortListing} from './site-manager.mjs';
import { readFile } from "node:fs/promises";
import { dateLabel, esc, keyOf } from "./editions.mjs";
import { topics, topicOptions } from "./article-topics.mjs";
import { authorName } from "./content-render.mjs";
import { readingLabel } from './reading-time.mjs';

function storyCard(story,topicLabels=topics) {
  const href = "{{page:" + story.key + "}}";
  const image = file => '<img src="' + esc(file.startsWith('/') || file.startsWith('http') ? file : '{{root}}assets/images/' + file) + '" alt="" loading="lazy">';
  const thumb = story.image ? '<a class="thumb" href="' + href + '" aria-label="' + esc(story.title) + '">' + image(story.image) + '</a>' : "";
  const topic = esc(topicLabels.get(story.topic) || story.topic || "Uncategorised");
  return '<article class="feed-item" data-topic="' + esc(story.topic || "uncategorised") + '" data-tags="'+esc(story.tags||'')+'">' + thumb +
    '<div class="feed-copy"><p class="archive-topic">' + topic + '</p><h2><a href="' + href + '">' + esc(story.title) + '</a></h2>' +
    '<div class="feed-author">' + (story.portrait ? image(story.portrait) : "") +
    '<small><span class="archive-author">' + esc(story.author) + '</span>, <time datetime="' + esc(story.date) + '">' + dateLabel(story.date) + '</time>'+(story.bodyHtml?' · <span class="reading-time" title="Estimated reading time">'+readingLabel(story.bodyHtml)+'</span>':'')+'</small></div>' +
    '<p>' + esc(story.summary) + '</p></div></article>';
}

export async function renderArchive(template, published, managed = null) {
  const imported = managed ? [] : JSON.parse(await readFile(new URL("./archive-stories.json", import.meta.url), "utf8"));
  const additions = managed ? managed.filter(r=>r.live?.kind==='article').map(r=>({...r.live,key:r.slug,image:r.live.cover,author:authorName(r.live,managed),portrait:managed.find(a=>a.id===r.live.authorId&&a.live)?.live.cover})) : published.filter(record => record.live.type === "article").map(record => ({...record.live, key:keyOf(record)}));
  const config=listingSettings('article');
  const stories = sortListing([...additions, ...imported],config.sort);
  template=template.replace(/(<form id="archive-search")/,(_,start)=>start+' data-page-size="'+config.pageSize+'" data-empty-text="'+esc(config.emptyText||'No matching stories')+'"');
  if(config.heading)template=template.replace(/<h1\b[^>]*>[\s\S]*?<\/h1>/,()=>'<h1>'+esc(config.heading)+'</h1>');
  if(config.intro)template=template.replace('</header>',()=>'<p class="deck">'+esc(config.intro)+'</p></header>');
  const orderLabels={newest:'Newest first',oldest:'Oldest first',title:'Title A–Z',manual:'Editorial order'};
  template=template.replace('<span>Newest first</span>',()=>'<span>'+(orderLabels[config.sort]||'Newest first')+'</span>');
  const topicLabels=new Map(topics);for(const term of liveSite('taxonomy')?.terms||[])if(term.type==='category')topicLabels.set(term.slug,term.name);
  const used = new Set(stories.map(story => story.topic || "uncategorised"));
  const choices = new Map([...topicLabels].filter(([id]) => used.has(id)));
  for(const topic of used)if(topic!=='uncategorised'&&!choices.has(topic))choices.set(topic,topic);
  if (used.has("uncategorised")) choices.set("uncategorised","Uncategorised");
  return template.replace("{{archive-options}}", () => topicOptions(choices))
    .replace("{{archive-count}}", () => stories.length + (stories.length === 1 ? " story" : " stories"))
    .replace("{{archive-stories}}", () => stories.map(story=>storyCard(story,topicLabels)).join("\n"));
}
