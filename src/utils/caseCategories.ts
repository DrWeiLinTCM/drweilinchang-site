export interface CaseCategory {
  key: string;
  label: string;
  tags: string[];
}

export const CASE_CATEGORIES: CaseCategory[] = [
  { key: 'all', label: '全部案例', tags: [] },
  {
    key: 'acupotomy',
    label: '針刀・乾針',
    tags: ['針刀治療', '小針刀', '乾針', '乾針治療'],
  },
  {
    key: 'dong',
    label: '董氏針灸',
    tags: ['董氏奇穴', '董氏針灸'],
  },
  {
    key: 'internal',
    label: '經方內科',
    tags: [
      '經方',
      '傷寒論',
      '內科',
      '中醫腸胃',
      '腸胃疾患',
      '胃食道逆流',
      '自律神經失調',
      '失眠',
      '心悸',
      '便秘',
      '胃痛',
      '腹瀉',
      '感冒',
      '咳嗽',
      '腸躁症',
      '頻尿',
      '經前症候群',
      '慢性疲勞',
      '胸悶',
      '暈眩',
      '鼻竇炎',
      '腸胃炎',
    ],
  },
];

export function getCaseCategoryKeys(tags: readonly string[]): string[] {
  return CASE_CATEGORIES
    .filter((cat) => cat.key !== 'all' && tags.some((tag) => cat.tags.includes(tag)))
    .map((cat) => cat.key);
}
