"""Reviewed curation for the user's first 21 posts. Idempotent; original 16 prompts stay intact."""
import json
import re
from pathlib import Path
from build_library import ROOT, read_json, write_json

INDEX = read_json(ROOT / 'index.json')
KNOWN = {entry['id'].split('-')[0]: entry['id'] for entry in INDEX['prompts']}
IMAGES = []
NEW_PROMPTS = []
COUNTER = 16


def prompt(post_id, key, title, sections, *, origin='image_inferred', tags=(), categories=(), series=None, negative=None, parameters=None, raw='', original=None, image_orders=(), note=None):
    global COUNTER
    COUNTER += 1
    pid = f'{COUNTER:03d}-{key}'
    parts = [{'section': name, 'text': text} for name, text in sections]
    p = {
        'schema_version': '1.0', 'id': pid, 'title': title,
        'platform': 'Midjourney' if raw else None,
        'language': 'zh-CN' if re.search(r'[\u4e00-\u9fff]', ''.join(s['text'] for s in parts)) else 'en',
        'category': '图像生成', 'categories': list(categories), 'tags': list(tags),
        'positive_prompt': parts, 'negative_prompt': negative,
        'parameters': parameters or {}, 'parameters_raw': raw,
        'provenance': {
            'type': origin, 'post_id': post_id,
            'source_url': read_json(ROOT / f'sources/xiaohongshu/{post_id}.json')['source_url'],
            'image_ids': [f'{post_id}-{n:02d}' for n in image_orders],
            'analysis_note': note or ('基于已查看的源图分析主体、构图、配色、光照与材质；不是作者原词，未推断模型、seed 或隐藏参数。' if origin == 'image_inferred' else '从帖子正文提取，去除宣传段落与话题标签，保留作者提供的画面描述。'),
        },
        'editorial_notes': ['图片反推提示词仅作为复用参考，不代表原图的实际生成过程。'] if origin == 'image_inferred' else ['作者原文与帖子快照保存在 sources/ 中，原始图片保存在 assets/images/ 中。'],
        'assembly': {'full_prompt': '依次用换行连接 positive_prompt 中的 text；按需添加反向提示词与 parameters_raw。'},
    }
    if series:
        p['series'] = series
    if original is not None:
        p['original_prompt'] = original
    directory = 'inferred' if origin == 'image_inferred' else 'extracted'
    relative = f'prompts/{directory}/{pid}.json'
    write_json(ROOT / relative, p)
    NEW_PROMPTS.append({k: p[k] for k in ('id', 'title', 'platform', 'category') } | {'path': relative})
    return pid


def add_post(post_id, categories, tags, rows, series=None):
    post_path = ROOT / f'sources/xiaohongshu/{post_id}.json'
    post = read_json(post_path)
    by_order = {im['order']: im for im in post['images']}
    if len(rows) != len(by_order):
        raise ValueError(f'{post_id}: expected {len(by_order)} image rows, got {len(rows)}')
    pids = []
    for order, row in enumerate(rows, 1):
        image = dict(by_order[order])
        title, description, linked, extra = row[:4]
        options = row[4] if len(row) > 4 else {}
        image.update({
            'post_id': post_id, 'title': title, 'description': description,
            'categories': options.get('categories', categories),
            'tags': list(dict.fromkeys(list(tags) + list(extra))),
            'prompt_ids': linked, 'role': options.get('role', 'example'),
            'classification_method': 'visual_review', 'reviewed_at': '2026-10-31',
            'prompt_relation': options.get('prompt_relation', 'example'),
        })
        if series:
            image['series'] = series
        IMAGES.append(image)
        pids.extend(linked)
    post['prompt_ids'] = list(dict.fromkeys(pids))
    post['curation_status'] = 'reviewed'
    write_json(post_path, post)


def known(n):
    return KNOWN[f'{n:03d}']


def repeat_rows(titles, descriptions, pids, extras=None, options=None):
    return [(title, desc, pids, extras[i] if extras else [], options or {}) for i, (title, desc) in enumerate(zip(titles, descriptions))]


def existing_posts():
    add_post('6adf2173000000001401beda', ['古风叙事','摄影与光影'], ['道观','雪景','木亭','凭栏望山','柔光','电影剧照'], repeat_rows(
        ['雪檐下的侧影','亭中望远山','栏前茶盏','雪亭静坐'],
        ['木亭中的女子侧身坐望蓝灰远山，暗木立柱构成前景。','女子坐于木栏旁，雪檐和层叠山影框住侧脸。','白色宽袖与栏前茶具，浅景深山景映衬半侧身人物。','雪檐下女子静坐，近景衣袖与深色木柱形成明暗层次。'], [known(4)]))
    add_post('6adb1aba0000000031024d0d', ['古风叙事','摄影与光影'], ['织女','铜镜倒影','拈线','暖侧光','面部特写','电影剧照'], repeat_rows(
        ['铜镜中的指尖','镜前微笑','纱影映面','织房镜前侧影'],
        ['铜镜内清晰的女子侧脸与抬起指尖，前景肩部柔化。','暖光中女子对镜轻笑，发簪与耳畔小花点明日常妆造。','细密日光条纹横过镜中脸颊与浅色衣领。','近肩与镜框交叠，女子抬手整理耳侧发丝。'], [known(7)]))
    add_post('6adb1a25000000002c0140fc', ['巨物与奇境','科幻与机械'], ['女战神','虎符','巨型石虎','神殿','极低机位','体积光'], repeat_rows(
        ['虎符号令','石虎降临','神殿立将','金光唤虎'],
        ['女将立于圆台下方，金色虎符指向高处的巨型石虎。','巨大虎爪与虎首压住画面上部，女将居于阶梯前。','石柱与虎像围合纵深，站立女将提供尺度参照。','圆台上的女将高举虎符，虎首与金色光尘形成视觉中心。'], [known(6)]))
    add_post('6adc690e0000000031037e3a', ['科幻与机械'], ['AAA游戏角色','写实CG','冷暖对照','手部动作','光线追踪'], [
        ('磁力与重力｜双角色封面','上方沙漠统治者与下方轨道领航员的拼图封面。',[known(8),known(9)],['双角色','拼图'],{'role':'cover'}),
        ('沙漠统治者｜磁力聚械','缠头巾的男性向前伸出机械手，沙漠背景中悬浮金属圆环。',[known(8)],['北非角色','沙漠','青铜装甲','磁力环']),
        ('轨道领航员｜重力聚合','短发女性抬手控制漂浮碎片，背后是冷蓝色轨道设施。',[known(9)],['女性角色','太空','航天服','重力球'])])
    add_post('6adc6efc000000002c025666', ['科幻与机械'], ['AAA游戏角色','写实CG','冷暖对照','能量操控','光线追踪'], [
        ('护盾与镜障｜双角色封面','极地战士与黑白礼服审判官上下排列的拼图封面。',[known(10),known(11)],['双角色','拼图'],{'role':'cover'}),
        ('极地研究战士｜极光护盾','厚重科考服女性伸手向前，右侧显现蓝绿色弧形能量护盾。',[known(10)],['极地','科考服','极光护盾','霜雪']),
        ('东亚审判官｜镜片屏障','黑白礼服人物举起控制环，反射碎片在右侧聚成屏障。',[known(11)],['中性角色','礼服','镜片','反射屏障'])])
    add_post('6adc8db600000000310347b7', ['古风叙事','摄影与光影'], ['日常叙事','双人构图','自然肤质','柔光','50mm镜头'], [
        ('书斋与竹编｜生活片场封面','书斋落墨和檐下修篮两张画面上下拼接。',[known(15),known(16)],['拼图','日常互动'],{'role':'cover'}),
        ('书斋逸趣｜落墨相嗔','执笔女子含笑侧望俯身男子，桌面纸墨与后方竹影分层。',[known(15)],['书斋','落墨','执笔','春日侧光']),
        ('竹编父女｜修篮会心','檐下父亲与成年女儿共同修补竹篮，指尖和竹篾清晰可见。',[known(16)],['竹编','父女','手工艺','檐下'])])
    add_post('6ae13b5e00000000280067b7', ['插画与风格'], ['三维手绘','角色设定','磨砂材质','白底','教程封面'], [
        ('三维手绘插画｜人物设定教程封面','白底角色插画拼图，前方深蓝外套人物与后方橙衣角色，带教程标题。',[known(1)],['风格转换','拼图'],{'role':'tutorial'})])
    add_post('6adc83d5000000003301e27c', ['巨物与奇境','摄影与光影'], ['巨型荷叶','汉服','湖面','极简','留白','尺度对比'], [
        ('巨荷之下｜原帖示例与提示词图','两幅巨型荷叶和湖畔白衣女子上下拼接，下方附英文提示词。',[known(12)],['拼图','图中文字'],{'role':'tutorial'})], series='中式巨物美学')
    add_post('6ae1ef1a000000002802b234', ['巨物与奇境','古风叙事','摄影与光影'], ['巨型猫咪','古装女子','森林','尺度对比','毛发质感'], [
        ('白猫守护｜林间小径','庞大灰白长毛猫俯视林间浅绿衣女子。',[known(2)],['低机位','森林秘境'],{'prompt_relation':'post_reference'}),
        ('溪畔巨猫相逢','清澈溪流两侧的古装女子与白色巨猫，树影覆盖水面。',[known(2)],['溪流','树影'],{'prompt_relation':'post_reference'}),
        ('山谷白猫与少女','两只不同尺度的白猫与粉衣女子聚在山谷圆形石台边。',[known(2)],['山谷','圆形石台'],{'prompt_relation':'post_reference'}),
        ('林间骑猫少女','粉衣女子坐在巨大长毛猫背上，近景猫脸与发丝沐浴林间日光。',[known(2)],['骑乘','近景猫脸']),
        ('树上俯看分拣莲蓬','橙白猫占据高处树枝，低处数名古装女子与猫咪围在一起。',[known(3)],['高角度俯拍','橙白猫','群像'])], series='猫之秘境')
    add_post('6ad19629000000001801802e', ['古风叙事','摄影与光影'], ['古装女子','自然光','浅景深','光影叙事'], [
        ('纱帘窥影','女子从青瓷色纱帘缝隙望来，背景深色人影朦胧。',[known(13)],['纱帘','遮挡','悬疑']),
        ('葡萄架下双姝','两名女子仰望藤架葡萄，竹篮与叶片形成低角度框景。',[known(14)],['葡萄架','双人构图','低机位']),
        ('帘后回眸','女子在薄纱与暖光间回眸，脸颊和发簪局部清晰。',[known(13)],['回眸','近景'],{'prompt_relation':'post_reference'}),
        ('溪石洗果','两名女子坐在溪边石上清洗红色果实，竹篮靠于一旁。',[known(14)],['溪流','洗果','双人构图'],{'prompt_relation':'post_reference'}),
        ('花间并肩','两名古装人物背向观众坐在花木间，远处庭院被暖光照亮。',[known(14)],['背影','花园','留白'],{'prompt_relation':'post_reference'})], series='古风｜光影叙事')
    titles=['纱窗后的雅集','厅堂与一束斜光','松下分坐','青衣凭栏','花坡下的行人','帘影中的琴席','空谷蓝衣','花海白衣','花前隔窗观雅集','屏风深处的茶席']
    desc=['透过花丛与高窗看见厅中群像，青绿树影与纱帘包围人物。','宽阔木厅深处的人物与画屏，前景大面积斜射日光留白。','大松树和山石旁的几组古装人物，草地占据画面多数区域。','蓝白古装女子半侧身站在木栏前，背景山雾柔化。','白色岩壁下的小人物穿行蓝色花海，草坡与山石形成尺度对照。','帘幕和画屏围住室内群像，人物集中于画面中部。','单独蓝衣人物站在起伏的草坡和蓝花之间。','白衣人物走过蓝色花坡，远处另有微小人影。','虚化蓝花位于前景，人物隔着木窗与纱帘坐于室内。','半透明屏风层层遮挡室内群像，前景深红器物压住画面底部。']
    rows=repeat_rows(titles,desc,[known(5)])
    rows=[(*row[:4], {'prompt_relation':'post_reference'} if i in (3,4,6,7) else {}) for i,row in enumerate(rows)]
    add_post('6ac64850000000001a02210a',['古风叙事','摄影与光影'],['宋式美学','低饱和','留白','园林','青绿'],rows)


def extracted_posts():
    post_id='6a6fe3f60000000022015f8a'
    desc=read_json(ROOT/f'sources/xiaohongshu/{post_id}.json')['description']
    desc=re.sub(r'#[^#]*\[话题\]#\s*','',desc).strip()
    positive, negative=desc.split('通用负面约束\n',1)
    chunks=positive.strip().split('\n')
    pid=prompt(post_id,'cyber-opera-identity','赛博戏师｜镜前换身份',[(f'原文段落 {i+1}',s) for i,s in enumerate(chunks)],origin='post_text',tags=['中式赛博','机械义体','戏曲','铜镜','冷暖光'],categories=['科幻与机械'],negative=negative,original=desc,image_orders=[1,2,3,4])
    add_post(post_id,['科幻与机械'],['中式赛博','写实CG','机械义体','暗青鎏金','冷暖光'],[
        ('戏师凝视','机械义手与凤冠戏服环绕女子脸部，金灯和冷青背景相对。',[pid],['戏曲妆造','特写']),
        ('镜前戏师','近景女戏师与机械手，镜前器物和华丽头面构成边框。',[pid],['铜镜','头面']),
        ('赤金刃光','披机械甲片的年轻角色凝视前方，长刃横过画面。',[pid],['长刃','局部光效'],{'prompt_relation':'post_reference'}),
        ('机关面具浮现','女子坐在镜前，发光机械面具浮在她伸出的手上方。',[pid],['悬浮面具','镜面'])])
    for post_id,key,title,tags in [
        ('6adb2163000000002c010313','apprentice-yawning-fox','御兽学徒｜灵狐打哈欠',['御兽学徒','白狐','召唤符','喜剧反差']),
        ('6ae1a2d00000000035030b15','tang-palace-lotus-gathering','盛唐御苑｜画舫采莲',['盛唐','采莲','群像','荷塘','丝绸披帛'])]:
        desc=read_json(ROOT/f'sources/xiaohongshu/{post_id}.json')['description']
        core=desc[desc.index('【主体】'):desc.index('💡')].strip()
        sections=[];negative=None
        for match in re.finditer(r'【([^】]+)】([^【]+)',core):
            name,text=match.groups();text=text.strip()
            if '负面' in name:negative=text
            else:sections.append((name,text))
        pid=prompt(post_id,key,title,sections,origin='post_text',tags=tags,categories=['古风叙事','摄影与光影'],negative=negative,original=core,image_orders=[1,2,3,4])
        if 'fox' in key:
            titles=['符起狐倦','院中召唤','晨光御兽','符纸与白狐']
            captions=['持符女子站在庭院中，脚边白狐抬头，前景有柔化物体。','人物完整站姿与小白狐同框，符纸在晨光下漂浮。','双髻女子举朱红符，白狐位于脚前，树影和金尘相叠。','女子与白狐站在院中，晨雾和浅色长袍形成柔和层次。']
        else:
            titles=['御苑泛舟','荷塘笑语','碧水采莲','金光画舫']
            captions=['盛装女子围坐轻舟，荷花和宫苑灯影铺开。','舟上女子彼此传递荷叶与莲蓬，水波映亮面部。','明亮荷塘中的仕女群像，花叶和薄纱层层交叠。','傍晚暖光下的采莲群像，舟与水面被金色反光包围。']
        add_post(post_id,['古风叙事','摄影与光影'],tags+['电影剧照','自然光'],repeat_rows(titles,captions,[pid]))


def ocr_posts():
    post_id='6adb4e2d000000002c013999'
    titles=['竹海','屋顶夜追','飞檐走壁','酒楼一战之后','湖面点水','闺房夜书','武当云海','瀑布后的山洞','剑与茶','碧崖石桥']
    descriptions=['竹梢上的双人交锋，紫蓝薄雾与竹叶包围。','月夜屋顶上追逐的黑衣人，城中灯火在低处闪烁。','白墙旁的青衣女子跃起，衣袖向画面两侧展开。','女子立于木质酒楼的高处栏杆，窗光穿过昏暗厅堂。','白衣剑客踏过湖面，层叠山影在晨雾中消散。','烛光下女子临窗执笔，冷蓝夜色映入雕花木窗。','白衣人坐在高崖边缘，远方道观和云海层层展开。','女子在瀑布后靠岩歇息，水帘反射蓝绿光。','窗边木桌上的长剑与茶具，竹叶影子落在剑身。','白衣女子停在石拱桥上，松枝、山崖与云海在远方铺开。']
    pids=[]
    for i,title in enumerate(titles,2):
        raw=(ROOT/f'sources/ocr/{post_id}-{i:02d}.txt').read_text()
        text=' '.join(raw.split()).replace('ENGLISH PROMPT - MIDJOURNEY ','')
        positive=text.split('--no',1)[0].strip()
        positive=positive.replace('woman Ina black','woman in a black').replace('woman In plain','woman in plain').replace('streaming inthe wind','streaming in the wind').replace('lying ona dark','lying on a dark')
        negative=text.split('--no',1)[1].split('--chaos',1)[0].strip()
        params={'chaos':3,'aspect_ratio':'16:9','raw':True,'profile':['ieuavlc'],'stylize':150,'hd':True,'version':'8.2','no':[x.strip() for x in negative.split(',')]}
        suffix=f'--no {negative} --chaos 3 --ar 16:9 --raw --profile ieuavlc --stylize 150 --hd --v 8.2'
        pid=prompt(post_id,f'wuxia-{i-1:02d}',f'留白武侠｜{title}',[('图片中的英文提示词',positive)],origin='image_ocr',series='留白武侠',tags=['武侠','留白','胶片','青灰紫色调',title],categories=['古风叙事','摄影与光影'],negative=negative,parameters=params,raw=suffix,original=positive+' '+suffix,image_orders=[i],note='从源图右栏英文提示词转录，合并换行并结合放大图校正 OCR 误识别；profile 经源图核对为 ieuavlc。原始 OCR 文本保存在 sources/ocr/。')
        pids.append(pid)
    rows=[('留白武侠｜教程封面','古装女子近景与文章标题构成原帖封面。',[pids[7]],['封面','面部特写'],{'role':'cover'})]
    rows.extend((f'留白武侠｜{title}',desc,[pid],[title,'教程图'],{'role':'tutorial'}) for title,desc,pid in zip(titles,descriptions,pids))
    add_post(post_id,['古风叙事','摄影与光影'],['武侠','胶片','留白','青灰紫色调'],rows,series='留白武侠')


def infer_group(post_id, series, categories, common_tags, style, specs, covers=None):
    """Each specification was written after visually reviewing its corresponding source image."""
    pids=[]
    for order,title,caption,scene,tags in specs:
        pid=prompt(post_id,f'{post_id[-8:]}-scene-{order:02d}',title,
            [('构图、主体与环境',scene),('媒介、色彩与光影',style)],
            series=series,tags=common_tags+tags,categories=categories,image_orders=[order])
        pids.append(pid)
    by_order={spec[0]:(spec,pid) for spec,pid in zip(specs,pids)}
    rows=[]
    total=len(read_json(ROOT/f'sources/xiaohongshu/{post_id}.json')['images'])
    for order in range(1,total+1):
        if order in by_order:
            (_,title,caption,_,tags),pid=by_order[order]
            rows.append((title,caption,[pid],tags))
        else:
            cover=covers[order]
            title,caption,linked_orders=cover
            rows.append((title,caption,[by_order[n][1] for n in linked_orders],['拼图','封面'],{'role':'collage'}))
    add_post(post_id,categories,common_tags,rows,series=series)


def inferred_posts():
    infer_group('6adc98f5000000003201517e','雾中古城与胖将军',['插画与风格','古风叙事'],
        ['国风动画','几何造型','青绿淡紫','古城守卫','宽银幕'],
        'Stylized 2D animated feature concept art, simplified sculptural silhouettes, broad clean shapes, subtle painterly gradients. A cool palette of mint green, pale lavender and blue mountain mist, with small warm accents. Soft diffuse light, deep atmospheric perspective, quiet playful mood. Wide panoramic composition; no readable lettering.',[
        (2,'胖将军｜列阵之前','背对观众的圆胖将军手持长杆，右侧守卫持圆盾列队，远方山峰隐入晨雾。','A wide view from behind a stout general in a rounded dark green cloak, holding a long crooked staff. A row of small soldiers with round shields and upright spears fills the right side. Slender misty karst peaks and a pale green valley occupy the distance; a few dark birds punctuate the open sky. Low foreground grass, large clear silhouettes, asymmetrical composition.',['背影','圆盾','列阵']),
        (3,'雾中骑队','骑手与驮载行李的马匹从左侧进入辽阔山谷，画面右侧大幅留白。','A side view of a small procession of riders and laden horses moving from the left foreground toward the right across a pale grassy plain. Their dark, rounded shapes contrast with an expansive empty valley. Tall lavender and mint karst formations dissolve into mist in the background. Keep the right half spacious, with tiny distant riders and horizontal bands of landscape.',['骑队','山谷','负空间']),
        (4,'胖将军｜城外晨巡','圆胖将军独立于石灯旁，背后古城、青山和薄雾构成层次。','A large rotund general in pale mint armor and a short dark skirt stands prominently in the right foreground, his tiny head and broad torso exaggerated. A small stone lantern sits to the left. Behind him, an old Chinese gate and thin karst towers emerge from morning mist. Scatter low rounded shrubs and purple flowers around his feet, balancing the figure against spacious pale sky.',['夸张比例','石灯','城门']),
        (5,'城门前的驮马队','高大土色城墙下，驮马和持长矛守卫沿道路行进，左重右空。','A caravan of rounded pack horses and small guards carrying tall spears passes beneath a massive ochre crenellated city wall on the left. The wall and animals overlap in layered silhouettes. The right opens onto a bright misty valley with distant slender peaks and tiny figures. Long grass and a few scattered flowers sit along the bottom edge.',['城墙','驮马','行进队列']),
        (6,'山雾远行','微小的持圆盾将军走在草坡上，巨大山峰和横向彩色天空主导画面。','An extremely wide landscape with a tiny cloaked traveler carrying a large round shield near the lower center-right. A dark angular boulder anchors the foreground. Towering jade and lavender mountains rise from a mist-filled valley, while long horizontal bands of pale pink, blue and mint stretch across the sky. Let the landscape dwarf the solitary figure.',['山水','小人物','远景留白']),
        (7,'薄雾中的古城小屋','深色瓦顶小楼居于圆润山石与淡紫树丛之间，远方山峰隐没雾中。','A small Chinese building with a broad dark green tiled roof and a softly glowing round doorway sits in the lower middle of a broad misty landscape. Rounded mint boulders, pale lavender shrubs and a stone lantern frame the building. Thin monumental karst towers recede into blue-green fog. A winding pale path leads from the foreground toward the doorway.',['建筑场景','曲线屋顶','晨雾']),
        (8,'将军入城｜长矛剪影','鹿角盔守卫背向画面站在古城入口，左侧长矛队列与右侧竹影框住霞光。','A very wide view down a road toward a distant Chinese city. A small armored guard with an antler-shaped helmet stands back to camera near center, holding a round shield. Soldiers and tall spears form a dark vertical rhythm on the left; bamboo trunks frame the right. The city and jagged peaks glow in layered lavender and peach morning haze.',['鹿角盔','长矛','入口框景']),
        (9,'将军与队伍','胖将军持圆盾靠近画面左侧，身后守卫和竹林沿道路展开。','A friendly broad-bodied general with a tall mint helmet and short white beard stands in the left foreground, holding an oversized circular dark shield. A row of smaller soldiers with narrow spears recedes to the right. Bamboo, purple flowers and pale rocky peaks build a shallow layered environment. Keep the figure angular and rounded at once, with an amusingly tiny face.',['圆盾','角色群像','竹林'])
    ],covers={1:('雾中古城｜三景拼图','将军入城、小屋和城门骑队三幅宽银幕插画的原帖拼图。',[8,7,5])})

    env_style='Cinematic environment concept art with realistic game-rendered surfaces, restrained atmospheric depth and monumental architectural scale. Detailed concrete, metal, glass and debris, physically plausible directional lighting and deep occlusion. Use the described scene colors, small human scale cues where visible, and a wide panoramic frame. No added lettering or logos.'
    env_specs=[
        (2,'悬空体块｜冷光中庭','深色方块在巨大的冷色室内漂浮，顶部白光照亮中心人物。','A vast dark interior filled with suspended cuboid concrete volumes at different heights. A small human figure stands on an isolated central platform. A sharp white ceiling opening illuminates the upper center, while the sides fall into deep blue-green shadow. Layer stacked geometries and hanging fragments into a dizzying cavernous void.',['悬浮方块','冷青光','巨大室内']),
        (3,'金色坍城｜悬浮楼体','暖金色街区被上方悬浮的巨大楼体压迫，底部微小人物提供尺度。','A sunlit urban canyon disrupted by gigantic rectangular building slabs hanging and rotating overhead. Warm amber light burns through the upper right, picking out rough concrete edges, while the left street lies in brown shadow. A tiny person stands low in the frame beneath the massive architecture. Tilted volumes, broken facades, strong diagonal perspective and dust-filled distance.',['琥珀光','悬浮建筑','城市峡谷']),
        (4,'暗野微光','广阔黑暗荒地里，一个小人物望向地平线上微弱的白光。','An extremely wide desolate night landscape. A lone tiny human silhouette stands slightly right of center on uneven dark terrain. A narrow band of pale white light grazes the distant horizon and reveals broken rock textures, while most of the sky and foreground remain almost black. Sparse color, generous negative space and an ominously quiet atmosphere.',['极简','黑色荒原','地平线']),
        (5,'赤红轴线｜巨构长廊','对称混凝土长廊以中央一道鲜红裂隙为焦点，地面反射红光。','A symmetrical brutalist interior with repeated massive vertical columns on both sides of a long central passage. A thin blazing red vertical opening cuts down the distant center. Red light spills across the dark reflective floor and faintly stains the columns, while the upper ceiling disappears into blackness. A small central figure emphasizes the hall scale.',['红色光','对称构图','长廊']),
        (6,'灰雾街心','灰白雾笼罩废弃街道，孤独人物居于两侧暗楼之间。','Eye-level view along a deserted city street bordered by tall dark apartment blocks. A solitary person stands at the central vanishing point, almost swallowed by dense pale grey fog. Wet asphalt and scattered debris reflect the faint overcast sky. The architecture looms close on both sides, with foreground darkness framing a soft luminous distance.',['城市街道','灰雾','孤独人物']),
        (7,'琥珀露台｜几何城隙','金色日光下的矩形平台、建筑立面和下陷空间交错。','A broad elevated concrete terrace overlooking a deep geometric city void. Box-shaped buildings and blocky platforms interlock across the middle ground, some appearing displaced from their normal positions. Strong warm amber sunlight from the upper left creates long crisp shadows; cooler deep brown darkness fills the lower shafts. Small railings and street details establish monumental scale.',['金色日光','露台','几何建筑']),
        (8,'光门之前','微小人物沿明亮台面走向悬浮巨构，垂直金光主导中央。','A lone person walks away along a narrow bright platform toward a colossal dark suspended monolith. A vertical shaft of golden light divides the structure and lights the path. Smaller floating blocks gather at either side, and monumental walls disappear into warm dusty atmosphere. Use a low wide perspective, a centered pathway and an overwhelming contrast of tiny figure and giant geometry.',['金色光柱','悬浮巨构','尺度对比']),
        (9,'暗原孤亭','近乎全黑的荒野地平线上只留一座发出微光的窄小亭体。','A tiny isolated rectangular shelter with a dimly lit interior stands slightly left of center on a nearly featureless dark plain. Barely visible mountain silhouettes dissolve into deep blue-black night. Keep the illuminated rectangle very small, with vast empty sky and ground surrounding it. Extremely low-key lighting and minimal detail away from the focal point.',['黑夜','孤亭','大留白']),
        (10,'楼间日隙','高机位俯视狭窄城市街道，一侧楼面暖亮、另一侧冷暗。','A steep high-angle view down a narrow street between closely spaced old masonry buildings. Warm late-afternoon sun illuminates the facade on the left while the right remains cool and dark. Small parked cars and street debris collect far below. Vertical windows repeat into the distance, creating strong depth and a compressed canyon of architecture.',['俯视','街谷','冷暖分区']),
        (11,'金色竖窗大厅','对称暗色大厅中央是一面高耸的金色竖窗，近景桌椅被压成剪影。','A vast symmetrical modernist hall with a towering gold-lit vertical window at the far center. Thick dark ceiling slabs project inward from both sides. Low tables, chairs and small standing forms occupy the lower middle, silhouetted against the luminous backdrop. Black stone surfaces and reflective flooring accent the rigid architectural rhythm.',['对称大厅','金色竖窗','剪影']),
        (12,'蓝色裂隙｜巨门','冷青光照亮高大工业通道，小人物站在破碎几何门前。','A low wide view into a monumental industrial passage illuminated by cold cyan light. A small person stands at lower left beneath massive angular door frames, hanging structural fragments and sheer concrete walls. The far opening glows pale blue through suspended dust. Dark foreground girders frame the scene and exaggerate its depth.',['冷青光','工业通道','巨门']),
        (13,'蓝城异象｜悬球','蓝色废墟城市远处出现悬浮黑球和高耸体块，近处街道空旷。','A wide ruined cityscape under dense electric-blue atmosphere. A dark floating sphere hangs over the distant middle of the street above a tall suspended rectangular mass. Damaged urban blocks frame the sides, with rubble and abandoned street elements below. Faint cyan light penetrates haze and outlines the impossible geometries.',['蓝色城市','悬浮球体','超现实']),
        (14,'倾覆城市｜蓝雾','倾斜楼体压向蓝色街谷，电线与断裂结构在两侧交错。','An urban street transformed into a tilted maze of enormous leaning buildings and fractured concrete slabs. A large facade angles diagonally down from the left, while broken smaller structures disappear into a luminous cyan distance. Loose wires and dark rubble frame the foreground. Deep blue shadows and volumetric haze make the city feel submerged and unstable.',['倾斜建筑','蓝雾','城市畸变']),
        (15,'悬石街口','暖色旧街道上方漂浮着混凝土碎块，停靠车辆和碎石散布路面。','A wide view through a damaged old city street with abandoned cars along both curbs. Huge concrete fragments and smaller blocks hang in the bright dusty air above the road. Sunlight from the far center warms the brick facades and broken street surface. The left and right walls create a clear central corridor into chaos.',['悬浮碎块','旧街道','暖日光']),
        (16,'失重街谷','扭曲旧城区内车辆、路面和建筑碎片呈现失重翻转的空间。','A steeply distorted street canyon with masonry buildings curling inward and vehicles displaced into impossible positions. Broken pavement and angular concrete masses interrupt the center. Overcast white light enters from a narrow opening overhead, while lower facades and debris stay in green-grey shadow. Keep the perspective disorienting but architectural surfaces sharply readable.',['失重','扭曲透视','废弃车辆']),
        (17,'地下红影','巨大黑色结构柱从地下大厅中拔起，红色管线与少量白光点亮角落。','A cavernous underground industrial hall seen from a low angle. A massive dark support pier rises through the center, with red structural elements tracing parts of the upper space. A few stark white ceiling openings and small lit wall areas reveal concrete platforms far below. Let most of the volume fall into black and wine-red shadow.',['地下大厅','暗红光','巨柱']),
        (18,'高墙下的跃影','混凝土巨墙与旧街相接，远处一名悬跃人影被金色背光勾出。','A broad city street beside an enormous smooth concrete wall on the left and old brick buildings on the right. A small human figure appears suspended or leaping in the bright distant gap. Damaged vehicles, barricades and wet rubble occupy the foreground. Warm backlight cuts through pale dust, contrasting massive flat architecture with intricate street detail.',['跃起人物','混凝土巨墙','背光']),
        (19,'暗室秋庭','昏暗建筑内部一棵金黄树木与满地落叶形成明亮色块。','A hidden autumn courtyard enclosed by tall nearly black architectural walls. A luminous golden-leaved tree grows at the left, scattering vivid yellow leaves across a wet floor and a pale low concrete edge. A small cool-white light glimmers deep in the background. Keep the center warmly illuminated and the surrounding space almost black.',['金色树叶','室内庭院','黑金对比']),
        (20,'水下废厅｜天光出口','暗色废墟大厅里积水反光，倾覆结构指向远端明亮出口。','A flooded concrete hall with collapsed beams and tangled heavy debris piled on the right. A single jagged opening at the far end pours warm white daylight into the dark interior. Rippling shallow water reflects the light across the floor. Frame the illuminated exit with thick sloping black concrete planes and retain a low, wide camera position.',['积水','出口天光','坍塌结构']),
        (21,'倒置庭院','高角度城市庭院像被旋转过，墙面、窗户、树木与街道形成错位几何。','A disorienting high-angle view into a dense urban courtyard, with building facades rotated against one another as though gravity has shifted. Window grids, air-conditioning units, small trees and parked vehicles provide ordinary details within impossible geometry. Hard daylight illuminates beige walls and angular concrete slabs, while the deep center falls into shadow.',['俯视庭院','重力错位','日常细节']),
        (22,'赤色站台','红色灯光覆盖地下通道，广告箱和柱体沿纵深依次排列。','A long deserted underground station corridor in deep red and black. Lit advertising boxes and rectangular pillars repeat along the sides, with a few cool white panels breaking the darkness. The floor is glossy and slightly wet, reflecting red pools of light. Use an off-center perspective and heavy overhead shadows for restrained cinematic unease.',['地下站台','红色灯','重复透视']),
        (23,'蓝光断层｜城市通道','冷蓝巨构围成高耸街谷，近处人影极小，天空像裂隙般露出。','A towering fractured urban canyon viewed from street level. Large building fragments loom and overlap overhead, leaving a narrow irregular cyan opening in the sky. A tiny person near the bottom faces the monumental gap. Dark blue concrete surfaces, faint red windows and suspended dust establish a severe, unreal city scale.',['城市断层','冷蓝色','小人物']),
        (24,'玻璃幕墙内的日光','空旷工业楼层的巨幅玻璃幕墙透入自然光，结构框架与室内器物形成剪影。','An empty unfinished high-rise interior with a vast grid of floor-to-ceiling windows. Soft warm daylight reveals hazy buildings outside. Steel frames, construction materials and a few low work surfaces form dark silhouettes against the glass. Low eye-level panoramic framing, broad quiet floor area and fine dust in the window light.',['玻璃幕墙','室内天光','工业空间'])
    ]
    infer_group('6ad9d40a000000003101f542','控制共振｜场景视觉参考',['科幻与机械','风景与建筑'],['游戏场景','超现实建筑','环境概念设计','巨大尺度'],env_style,env_specs,
        covers={1:('控制共振｜场景拼图','金窗大厅、金色街谷与蓝光断层三个游戏场景的原帖拼图。',[11,18,23])})

    horror_style='Detailed hand-painted Chinese folkloric fantasy illustration, fine flowing outlines and decorative silhouettes. Muted sage green, smoky blue-grey, pale ochre and tiny vermilion accents, soft paper-like texture, delicate translucent mist and restrained glow. A whimsical uncanny festival procession, intricate costumes and calm rhythmic staging; no gore.'
    infer_group('6ae324ff00000000030019ac','东方百鬼｜万圣夜游',['插画与风格','巨物与奇境'],['中式怪谈','百鬼夜行','精细线描','低饱和'],horror_style,[
        (1,'百鬼夜游｜红月仪仗','红月下众多戴面具的异兽和鬼怪手持幡伞行进，朱红角色居中。','A crowded Chinese ghost procession beneath a large pale red moon. A tall vermilion-robed masked figure stands at center, surrounded by small round-eyed spirits, horned masked attendants, beast-headed walkers and tasselled ceremonial parasols. Layer the figures across the lower two thirds, with thin poles and streamers rising into an open blue-grey sky.',['红月','仪仗伞','鬼怪群像']),
        (2,'百鬼夜游｜伞下长队','高低错落的兽面角色排列成长队，长柄灯伞与轻烟伸向上方。','A vertical composition of an uncanny ceremonial parade. Tall beast-headed masked figures in ornate robes rise among many small goblin-like attendants. A long-handled paper parasol hangs at upper left, with thin ribbons and dangling charms. Place the densest overlapping costumes near the bottom and dissolve feet into pale green mist, leaving spacious smoky sky above.',['竖向队列','兽面','灯伞']),
        (3,'百鬼夜游｜青烟高冠','高冠异兽立于浅绿烟雾中，细长身体与层叠衣饰形成垂直节奏。','An elongated masked spirit with curling horn-like ornaments and a high ceremonial crown towers above a small gathering of ghostly attendants. Long robes, thin limbs, paper charms and pale flame-shaped wisps weave together in the lower frame. A sparse blue-grey background emphasizes their curious faces and delicate outlines. Use a calm upright arrangement rather than dramatic action.',['高冠','青烟','细长造型'])
    ],covers={4:('百鬼夜游｜局部三联','面具特写、青烟队列与红月夜游的三联拼图。',[1,2,3]),5:('百鬼夜游｜上下双景','青烟队列和红月仪仗两幅作品的上下拼图。',[2,1]),6:('百鬼夜游｜细节长卷','面具、仪仗伞、衣饰与鬼怪队伍的四段细节拼图。',[1,2,3]),7:('百鬼夜游｜角色局部','青烟高冠角色与局部细节的分栏拼图。',[3])})

    garden_style='Wide side-view environment illustration with refined architectural detail and graphic silhouettes. Deep indigo and muted lavender moonlight contrast with small warm red-orange windows. Layer ink-dark pine branches, pale mist, tiled roofs and water reflections. A still, uncanny Chinese garden atmosphere with painterly texture and generous negative space.'
    infer_group('6acc31b00000000002013715','东方怪谈｜夜园',['插画与风格','风景与建筑'],['中式庭院','月夜','古树框景','冷暖光'],garden_style,[
        (2,'夜园｜月下曲松','粗黑松枝横跨画面，院门和红窗建筑沿水岸展开，月色映亮上方薄雾。','A large twisting black pine grows from the left foreground and sweeps across the upper center, framing a Chinese courtyard beyond a still pond. A pale circular gate stands left of center; dark tiled roofs and softly glowing red windows extend to the right. A small moon shines through hanging branches. Keep architectural reflections faint and horizontal.',['月亮','圆门','池水']),
        (3,'夜园｜枝影压檐','巨松黑色剪影盘踞前景，右侧红色厅堂和圆月在垂枝间若隐若现。','A dense silhouette of an old pine trunk arcs diagonally across the center of a panoramic Chinese garden. Behind it, connected tiled pavilions sit along a pale water edge, with red-lit wooden walls and a round moon above. Long drooping branches veil the sky, while layered walls and rooflines recede softly into grey mist.',['斜向树干','红窗','水岸']),
        (4,'夜园｜树下回廊','树干从左侧扭转伸向右方，两侧亭台被冷月与暖窗光分开。','An immense contorted pine trunk rises from the lower left and bends across the top, its flat branch canopy framing a distant row of garden buildings. A pale circular opening sits near the water at left, while a warm red pavilion anchors the right. Fine hanging foliage, distant grey hills and soft reflections complete the quiet moonlit scene.',['回廊','黑树剪影','庭园建筑'])
    ],covers={1:('夜园｜三幅场景拼图','三幅月夜古树与庭园场景的原帖纵向拼图。',[2,3,4])})

    lake_style='Lush painterly storybook illustration with detailed moss, ferns, water plants and layered forest foliage. Deep emerald and dark teal water, soft sunlit yellow-green vegetation and gentle atmospheric haze. Quiet compassionate fantasy, enormous but friendly creatures, tiny human figures, no aggression. Vertical composition with a readable waterline and subtle underwater light rays.'
    infer_group('6aa67333000000002902d7ba','湖上人间｜水下秘境',['插画与风格','巨物与奇境'],['水下秘境','森林湖泊','温柔巨兽','上下分层','治愈插画'],lake_style,[
        (1,'湖兽秘境｜双层相遇','上方木栈上的小人物与湖面巨兽相对，下方植被覆盖的湖兽载着微小骑者游过水下森林。','A forest lake divided horizontally near the upper third. Above water, a tiny person waits on a wooden dock beside a huge rounded moss-covered lake spirit. Below the dark green surface, another broad-backed gentle creature covered in trailing vegetation swims past ferns and submerged trees, carrying a tiny child. Give the underwater world most of the vertical frame.',['木栈','双层空间','正面巨兽']),
        (2,'湖兽秘境｜绿丘潜游','水面上的圆丘形湖兽与水下横向游动的巨兽呼应，骑者小如一点。','A cross-section view of a tranquil green lake. A tiny dock and seated figure sit at upper left beside a rounded island-like creature covered in dense moss. Beneath the waterline, a long gentle lake beast swims horizontally across the lower half, with a small child perched on its plant-covered back. Dense sunlit woodland fills the upper background; submerged foliage frames the bottom.',['横向巨兽','苔藓圆丘','小骑者']),
        (3,'湖兽秘境｜岸边凝望','木栈上的人影面对水岸的长苔巨兽，下方小骑者穿过明亮水草。','An enormous long-haired mossy lake creature rests at the right shore, its pale round face looking toward a small person on a dock at left. The waterline crosses near the upper third. Below, a smaller moss-covered swimming creature carries a tiny rider through luminous underwater leaves. Dark foreground plants create a leafy frame around the clearer center.',['岸边巨兽','隔水相望','水草']),
        (4,'湖兽秘境｜深林垂藤','苔藓巨兽隐于岸边深绿树影中，水下骑者独自穿过幽暗草木。','A dark forest lake with a towering moss-covered spirit tucked into the right shore, curtains of hanging vines concealing much of its face. A tiny seated person and dock occupy the upper left. The surface forms a quiet horizontal divider, with a small rider on a gentle aquatic creature far below among dense submerged leaves and pale shafts of green light.',['深绿森林','垂藤','暗水']),
        (5,'湖兽秘境｜小舟与绿岛','小舟停在湖面中央，水下庞大绿色生灵与船中人影形成尺度对照。','A tiny wooden boat carrying two small figures rests on a still lake beneath a forest canopy. The waterline sits near the upper third, revealing a huge plant-draped gentle creature below, its round face visible through trailing green tendrils. A much smaller rider and swimming companion occupy the lower right among sunlit aquatic plants. Emphasize the immense scale difference without menace.',['小舟','绿色岛兽','尺度对照']),
        (6,'湖兽秘境｜垂绿深潭','水下巨兽背上的长藤垂入深绿水中，微小骑者从下方经过。','A narrow band of forest and shore lies above a calm waterline high in the image. Underneath, the immense flank of a vegetation-covered lake creature stretches from the right, with long curtains of moss descending through the water. A tiny child rides a smaller rounded creature near the lower middle. Dark tree silhouettes at left and bright submerged plants at bottom frame the deep green space.',['长藤','深潭','高水位线']),
        (7,'湖兽秘境｜叶间漫游','水面小舟与水下长背巨兽相对，巨兽背上长满苔藓，骑者沿光亮处前行。','At a forest lake edge, a tiny person sits in a small boat near the upper left. Beneath the horizontal surface, a broad moss-covered creature with a gentle rounded snout swims toward the left, a tiny child seated on its back. Layer bright fern-like plants in the lower foreground and deep dark aquatic forest behind; the upper right becomes a softly lit green hill.',['长背巨兽','水下漫游','蕨类框景']),
        (8,'湖兽秘境｜绿幕之下','水上两个人影立于岸边，水下大兽垂下浓密植被，一名骑者在绿意中穿行。','A bright narrow shore with two tiny human figures appears across the upper quarter of a vertical frame. Beneath it, a colossal gentle creature is partly concealed behind trailing green vegetation, with a pale round face at the right. A smaller mossy animal and its rider move through the clearer lower middle. Dense forest layers enclose both the air and underwater worlds.',['岸上人影','植被帷幕','水下骑行'])
    ])

    pixel_style='Highly detailed 2D pixel-art environment with crisp small pixel clusters and layered side-view staging. Dense flowers, ivy, tiled roofs, shopfronts and everyday objects, clear water reflections and soft cloud shapes. Cozy life-simulation game concept art, peaceful lived-in atmosphere, no action combat. Vertical framing, with the waterside town in the middle and leafy foreground silhouettes.'
    infer_group('6ad0f902000000001c00fe97','像素小镇｜骑车到日落',['插画与风格','风景与建筑'],['像素风','海边小镇','治愈游戏','骑行','水面倒影'],pixel_style,[
        (1,'像素小镇｜晴日水巷','花木与老房子围住滨水小街，自行车骑者经过，桥与云朵伸向远方。','A sunny waterside town seen from across a calm canal. Small cream and terracotta buildings with flower-filled balconies line a horizontal promenade, where a tiny cyclist rides beneath trees. In the distance, a railway bridge crosses blue water under large white clouds. Dark leaves frame the top left; violet flowers and the mirrored town fill the lower foreground.',['晴日','水巷','铁桥']),
        (2,'像素小镇｜花窗海湾','左侧绿植满墙的房屋映入水中，远处海湾与拱桥在蓝天下展开。','A bright coastal canal with a tall pale house covered in climbing greenery and pink flowers on the left. An open blue bay, distant arched bridge and puffy white clouds spread to the right. A small waterside railing and a tiny cyclist sit near the middle. Reflect the buildings and sky in turquoise water, with abundant flowers at the lower edge.',['蓝天','绿植阳台','海湾']),
        (3,'像素小镇｜橘色日落','橘粉色落日映亮海面，右侧房屋亮起窗灯，前景枝叶与木栈变成剪影。','A quiet waterfront street at sunset, viewed across a dark reflective canal. The orange sun sits low over the sea at left, while stacked flower-covered houses and warm shop windows rise along the right. A tiny cyclist travels along the promenade. Frame the scene with dark tree leaves above and wooden dock silhouettes below; peach and lavender clouds reflect in the water.',['日落','暖窗','橘粉天空']),
        (4,'像素小镇｜午后临水街','红瓦屋顶和店铺沿水岸排开，岸边小骑者与远方桥梁映入清澈水面。','A cheerful canal-side street with red-tiled cream buildings, hanging plants, shop awnings and a tiny cyclist passing a railing. White and peach clouds drift above a distant bridge and hazy coastal hills. Bright blue water mirrors the houses and sky, while flowering shrubs, a mooring post and a small white bird decorate the foreground. Sunlit pastel colors and richly layered daily-life details.',['午后','红瓦','滨水街景'])
    ])


def finish():
    # Replace only this batch's records; retain later additions and user annotations.
    entries={entry['id']:entry for entry in INDEX['prompts']}
    entries.update({entry['id']:entry for entry in NEW_PROMPTS})
    INDEX['prompts']=sorted(entries.values(),key=lambda entry:entry['id'])
    INDEX['title']='拾像 · 灵感素材库提示词索引'
    write_json(ROOT/'index.json',INDEX)
    batch_posts={image['post_id'] for image in IMAGES}
    retained=[image for image in read_json(ROOT/'assets/manifest.json',{'images':[]})['images'] if image['post_id'] not in batch_posts]
    write_json(ROOT/'assets/manifest.json',{'schema_version':'1.0','images':IMAGES+retained})
    print(f'{len(INDEX["prompts"])} prompts; {len(IMAGES)} individually reviewed images')


if __name__ == '__main__':
    existing_posts()
    extracted_posts()
    ocr_posts()
    inferred_posts()
    finish()
