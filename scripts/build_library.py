"""Build a file://-compatible, offline catalogue from the editable JSON records."""
import json
import re
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def read_json(path, default=None):
    return json.loads(path.read_text(encoding='utf-8')) if path.exists() else default


def write_json(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


def prompt_text(prompt):
    if prompt.get('original_prompt'):
        return prompt['original_prompt']
    positive = '\n'.join(section['text'] for section in prompt.get('positive_prompt', []))
    if prompt.get('parameters_raw'):
        positive += ' ' + prompt['parameters_raw']
    if prompt.get('negative_prompt') and '--no ' not in prompt.get('parameters_raw', ''):
        positive += '\n\n反向提示词：' + prompt['negative_prompt']
    return positive


def categories_for(prompt):
    text = ' '.join([prompt.get('title', ''), ' '.join(prompt.get('tags', [])), prompt.get('series', '')]).lower()
    rules = {
        '古风叙事': ['宋代', '古风', '汉服', '道观', '文人', '织女', '书斋', '竹编', '纱帘', '葡萄架'],
        '科幻与机械': ['机械', '赛博', '科幻', '领航', '轨道', '护盾', '战士', '审判', 'aaa', '游戏角色'],
        '巨物与奇境': ['巨型', '巨物', '巨虎', '巨荷', '女战神', '奇幻', '猫之秘境'],
        '插画与风格': ['插画', '手绘', '风格转换', '黏土'],
        '摄影与光影': ['摄影', '电影', '镜头', '光影', '胶片', '剧照'],
        '平面与设计': ['海报', '平面', '字体', '设计'],
        '产品与静物': ['产品', '静物', '商品'],
        '风景与建筑': ['风景', '建筑', '山水'],
    }
    result = [name for name, words in rules.items() if any(word in text for word in words)]
    return result or ['其他素材']


def build(root=ROOT):
    index = read_json(root / 'index.json', {'prompts': []})
    annotations = read_json(root / 'data/annotations.json', {})
    prompts = []
    seen = set()
    for entry in index['prompts']:
        path = root / entry['path']
        prompt = read_json(path)
        if not prompt:
            raise ValueError(f'Missing prompt: {path}')
        if prompt['id'] in seen:
            raise ValueError(f'Duplicate prompt ID: {prompt["id"]}')
        seen.add(prompt['id'])
        prompt['file'] = entry['path']
        prompt['full_text'] = prompt_text(prompt)
        prompt['categories'] = prompt.get('categories') or categories_for(prompt)
        prompt['origin'] = prompt.get('provenance', {}).get('type', 'user_provided')
        prompts.append(prompt)
    prompt_map = {p['id']: p for p in prompts}
    posts = [read_json(p) for p in sorted((root / 'sources/xiaohongshu').glob('*.json'))]
    post_map = {p['id']: p for p in posts}
    manifest = read_json(root / 'assets/manifest.json', {'images': []})
    images = []
    for image in manifest['images']:
        if not (root / image['path']).is_file():
            raise ValueError('Missing image: ' + image['path'])
        image = dict(image)
        image.update(annotations.get(image['id'], {}))
        for pid in image.get('prompt_ids', []):
            if pid not in prompt_map:
                raise ValueError('Unknown prompt reference: ' + pid)
        images.append(image)
    image_map = {im['id']: im for im in images}
    if len(image_map) != len(images):
        raise ValueError('Duplicate image ID')
    items, covered = [], set()
    for image in images:
        linked = [prompt_map[pid] for pid in image.get('prompt_ids', [])]
        covered.update(p['id'] for p in linked)
        post = post_map.get(image.get('post_id'), {})
        item = {
            **image,
            'kind': 'image',
            'title': image.get('title') or (linked[0]['title'] if linked else post.get('title', '未命名素材')),
            'tags': image.get('tags', []),
            'categories': image.get('categories', []) or ['其他素材'],
            'origins': sorted({p['origin'] for p in linked}),
            'series': image.get('series') or next((p.get('series') for p in linked if p.get('series')), ''),
            'source_title': post.get('title', ''),
            'source_url': post.get('source_url', ''),
            'author': post.get('author', {}).get('name', ''),
        }
        item['search_text'] = ' '.join([item['title'], item.get('description', ''), item.get('series') or '', item['source_title'], item['author'], ' '.join(item['tags']), ' '.join(item['categories']), ' '.join(p['full_text'] for p in linked)]).lower()
        items.append(item)
    for prompt in prompts:
        if prompt['id'] not in covered:
            item = {
                'id': prompt['id'], 'kind': 'prompt', 'title': prompt['title'],
                'prompt_ids': [prompt['id']], 'tags': prompt.get('tags', []),
                'categories': prompt['categories'], 'origins': [prompt['origin']],
                'series': prompt.get('series', ''), 'path': None,
            }
            item.update(annotations.get(item['id'], {}))
            item['search_text'] = ' '.join([item['title'], item.get('series') or '', ' '.join(item['tags']), ' '.join(item['categories']), prompt['full_text']]).lower()
            items.append(item)
    inbox = read_json(root / 'sources/inbox.json', {'urls': []})
    for url in inbox['urls']:
        pid = url.split('?')[0].rstrip('/').split('/')[-1]
        if pid not in post_map:
            posts.append({'id': pid, 'source_url': url, 'status': 'pending', 'title': '等待采集', 'images': []})
    category_counts = Counter(c for item in items for c in item['categories'])
    tag_counts = Counter(t for item in items for t in item['tags'])
    library = {
        'schema_version': '2.0',
        'title': '拾像 · 灵感素材库',
        'generated_at': datetime.now(timezone.utc).isoformat(),
        'stats': {
            'prompt_count': len(prompts), 'image_count': len(images), 'post_count': len(posts),
            'pending_post_count': sum(p.get('status') != 'downloaded' for p in posts),
            'inferred_prompt_count': sum(p['origin'] == 'image_inferred' for p in prompts),
        },
        'categories': [{'name': name, 'count': count} for name, count in category_counts.most_common()],
        'tags': [{'name': name, 'count': count} for name, count in tag_counts.most_common()],
        'prompts': prompts, 'images': images, 'posts': posts, 'items': items,
    }
    write_json(root / 'data/library.json', library)
    # A plain script works even when index.html is opened directly from Finder.
    raw = json.dumps(library, ensure_ascii=False).replace('<', '\\u003c').replace('\u2028', '\\u2028').replace('\u2029', '\\u2029')
    (root / 'data/library.js').write_text('window.MATERIAL_LIBRARY = ' + raw + ';\n', encoding='utf-8')
    return library


if __name__ == '__main__':
    library = build()
    print(json.dumps(library['stats'], ensure_ascii=False))
