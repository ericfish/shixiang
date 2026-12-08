import hashlib
import json
import sys
import unittest
from pathlib import Path
from zipfile import ZipFile
from xml.etree import ElementTree
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
from build_library import prompt_text


class LibraryIntegrityTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.data = json.loads((ROOT / 'data/library.json').read_text())
        cls.manifest = json.loads((ROOT / 'assets/manifest.json').read_text())

    def test_every_queued_post_has_a_record_and_downloads_are_reviewed(self):
        queued = json.loads((ROOT / 'sources/inbox.json').read_text())['urls']
        note_ids = [url.split('?')[0].split('/')[-1] for url in queued]
        posts = {p['id']: p for p in self.data['posts']}
        self.assertEqual(len(note_ids), len(set(note_ids)))
        self.assertEqual(set(note_ids), set(posts))
        for note_id in note_ids:
            post = posts[note_id]
            self.assertIn(post['status'], ('downloaded', 'partial', 'failed', 'login_required'), note_id)
            if post['status'] in ('downloaded', 'partial'):
                self.assertTrue((ROOT / f'sources/raw/{note_id}.json').is_file(), note_id)
            else:
                self.assertTrue(post.get('error'), note_id)
            expected = [im['id'] for im in post['images'] if im['status'] == 'downloaded']
            if expected:
                self.assertEqual(post['curation_status'], 'reviewed', note_id)
            if post['status'] == 'downloaded':
                self.assertTrue(expected, note_id)
                self.assertEqual(len(expected), len(post['images']), note_id)
            actual = [im['id'] for im in self.data['images'] if im['post_id'] == note_id]
            self.assertEqual(expected, actual)

    def test_every_image_is_local_readable_classified_and_linked(self):
        pids = {p['id'] for p in self.data['prompts']}
        ids = set()
        for image in self.manifest['images']:
            self.assertNotIn(image['id'], ids)
            ids.add(image['id'])
            self.assertTrue(image['categories'])
            self.assertTrue(image['tags'])
            self.assertTrue(image['title'])
            self.assertTrue(image['description'])
            self.assertTrue(image['source_url'])
            self.assertEqual(image['classification_method'], 'visual_review')
            self.assertTrue(image['prompt_ids'])
            self.assertTrue(set(image['prompt_ids']) <= pids)
            path = ROOT / image['path']
            self.assertEqual(hashlib.sha256(path.read_bytes()).hexdigest(), image['sha256'])
            with Image.open(path) as im:
                self.assertEqual(im.size, (image['width'], image['height']))
                im.verify()
            with Image.open(ROOT / image['thumbnail']) as thumbnail:
                thumbnail.verify()
        self.assertEqual(ids, {image['id'] for image in self.data['images']})

    def test_original_prompts_reused_and_all_provenance_explicit(self):
        covered = {pid for image in self.data['images'] for pid in image['prompt_ids']}
        original = [p for p in self.data['prompts'] if int(p['id'].split('-')[0]) <= 16]
        self.assertEqual(len(original), 16)
        for prompt in original:
            self.assertIn(prompt['id'], covered)
            self.assertEqual(prompt['origin'], 'user_provided')
        inferred = [p for p in self.data['prompts'] if p['origin'] == 'image_inferred']
        self.assertGreaterEqual(len(inferred), 49)
        for prompt in inferred:
            self.assertEqual(prompt['parameters'], {})
            self.assertEqual(prompt['parameters_raw'], '')
            self.assertTrue(prompt['provenance']['image_ids'])
            self.assertTrue(prompt['provenance']['source_url'])
        self.assertGreaterEqual(sum(p['origin'] == 'image_ocr' for p in self.data['prompts']), 10)
        self.assertGreaterEqual(sum(p['origin'] == 'post_text' for p in self.data['prompts']), 3)

    def test_prompt_index_and_copy_text_are_complete(self):
        index = json.loads((ROOT / 'index.json').read_text())
        ids = [entry['id'] for entry in index['prompts']]
        self.assertEqual(len(ids), len(set(ids)))
        self.assertEqual(ids, [prompt['id'] for prompt in self.data['prompts']])
        for prompt in self.data['prompts']:
            stored = json.loads((ROOT / prompt['file']).read_text())
            self.assertEqual(prompt['full_text'], prompt_text(stored))
            self.assertTrue(prompt['full_text'].strip())
            if stored.get('original_prompt'):
                self.assertEqual(prompt['full_text'], stored['original_prompt'])

    def test_attachment_prompts_preserve_author_text(self):
        posts = {post['id']: post for post in self.data['posts']}
        attachment_prompts = [prompt for prompt in self.data['prompts'] if prompt['origin'] == 'post_attachment']
        self.assertTrue(attachment_prompts)
        ns = {'w': 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'}
        for prompt in attachment_prompts:
            source = prompt['provenance']
            attachment = posts[source['post_id']]['attachment']
            self.assertEqual(attachment['status'], 'downloaded')
            self.assertEqual(attachment['id'], source['attachment_id'])
            self.assertEqual(attachment['url'], source['attachment_url'])
            self.assertEqual(attachment['path'], source['attachment_path'])
            path = ROOT / attachment['path']
            self.assertEqual(hashlib.sha256(path.read_bytes()).hexdigest(), attachment['sha256'])
            with ZipFile(path) as docx:
                doc = ElementTree.fromstring(docx.read('word/document.xml'))
            paragraphs = [''.join(t.text or '' for t in p.findall('.//w:t', ns))
                          for p in doc.findall('./w:body/w:p', ns)]
            self.assertEqual(prompt['full_text'], '\n'.join(paragraphs))


if __name__ == '__main__':
    unittest.main()
