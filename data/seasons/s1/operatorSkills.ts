import type {OperatorSkillProfile} from '../../types.ts';

/**
 * 序列Ⅰ全可用干员（固定池、历史归档、自选六星与特派/预备替补）的技能元数据与携带推荐。
 *
 * skills          按 1→3 顺序排列的官方技能名称与本地图标 ID（assets/img/skills/<icon>.webp）
 * defaultSkill    固定池棋子在卫戍中的官方默认技能序号（activity_table defaultSkillIndex + 1）
 * substituteSkill 系统原型/预备干员作为未持有替补登场时锁定的技能序号（backupCharSkillIndex + 1）
 * recommended     卫戍自动作战下的通用首选技能序号
 * alt             常见次选或特定对策备选技能序号
 * note            一句话推荐理由（支持 <时机> 与 【盟约】 富文本标记）
 * variants        不同流派或定位下的技能切换说明（内置流派的 skills 覆写也会在详情自动汇总）
 * wikiPage        PRTS Wiki 页面标题与站内名称不同时的精确映射
 */
export const S1_OPERATOR_SKILLS: Readonly<
  Record<string, OperatorSkillProfile>
> = {
  折桠: {
    skills: [
      {
        index: 1,
        name: '绝境抵抗',
        icon: 'skchr_branch_1',
      },
      {
        index: 2,
        name: '生存决心',
        icon: 'skchr_branch_2',
      },
    ],
    defaultSkill: 2,
    recommended: 2,
    alt: 1,
    note: '自回群攻附带战栗控场，前期守线清杂更稳',
  },
  艾丝黛尔: {
    skills: [
      {
        index: 1,
        name: '攻击力强化·β型',
        icon: 'skcom_atk_up_2',
      },
      {
        index: 2,
        name: '舍身突击',
        icon: 'skchr_estell_2',
      },
    ],
    defaultSkill: 1,
    recommended: 1,
    alt: 2,
    note: '自回不掉奶，稳定开技能叠【萨尔贡】层数；2技禁疗易暴毙',
  },
  幽灵鲨: {
    skills: [
      {
        index: 1,
        name: '攻击力强化·γ型',
        icon: 'skcom_atk_up_3',
      },
      {
        index: 2,
        name: '肉斩骨断',
        icon: 'skchr_ghost_2',
      },
    ],
    defaultSkill: 1,
    recommended: 2,
    alt: 1,
    note: '锁血抗高压波次与精英，配合【不屈】容错高',
  },
  野鬃: {
    skills: [
      {
        index: 1,
        name: '骑枪刺击',
        icon: 'skchr_wildmn_1',
      },
      {
        index: 2,
        name: '夹枪冲锋',
        icon: 'skchr_wildmn_2',
      },
    ],
    defaultSkill: 2,
    recommended: 2,
    alt: 1,
    note: '推开控场并扩大范围；纯落地叠【卡西米尔】可带1技抢攻速',
  },
  慕斯: {
    skills: [
      {
        index: 1,
        name: '挠伤',
        icon: 'skchr_frncat_1',
      },
      {
        index: 2,
        name: '炸毛',
        icon: 'skchr_frncat_2',
      },
    ],
    defaultSkill: 1,
    recommended: 1,
    note: '5技力自动触发降攻，高频法伤平滑过渡',
  },
  角峰: {
    skills: [
      {
        index: 1,
        name: '体能强化',
        icon: 'skchr_yak_1',
      },
      {
        index: 2,
        name: '抗寒体质',
        icon: 'skchr_yak_2',
      },
    ],
    defaultSkill: 2,
    recommended: 2,
    alt: 1,
    note: '高额法抗针对法伤特训与领袖，前排抗压更扎实',
  },
  灰喉: {
    skills: [
      {
        index: 1,
        name: '飞羽',
        icon: 'skchr_swllow_1',
      },
      {
        index: 2,
        name: '回流',
        icon: 'skchr_swllow_2',
      },
    ],
    defaultSkill: 2,
    recommended: 2,
    alt: 1,
    note: '三连射爆发吃满【精准】加成；缺攻回环境可用1技自动充能',
  },
  深靛: {
    skills: [
      {
        index: 1,
        name: '灯塔守卫者',
        icon: 'skchr_indigo_1',
      },
      {
        index: 2,
        name: '光影迷宫',
        icon: 'skchr_indigo_2',
      },
    ],
    defaultSkill: 2,
    recommended: 2,
    alt: 1,
    note: '束缚联动持续法伤，契合控制与对空过渡',
  },
  卡达: {
    skills: [
      {
        index: 1,
        name: '攻击力强化·β型',
        icon: 'skcom_atk_up_2',
      },
      {
        index: 2,
        name: '同步索敌攻击',
        icon: 'skchr_cammou_2',
      },
    ],
    defaultSkill: 2,
    recommended: 2,
    alt: 1,
    note: '浮游单元多段高频法伤并带晕眩，极契合【奥术】与【灵巧】',
  },
  摆渡人: {
    skills: [
      {
        index: 1,
        name: '奔流',
        icon: 'skchr_varkis_1',
      },
      {
        index: 2,
        name: '同胞的意志',
        icon: 'skchr_varkis_2',
      },
    ],
    defaultSkill: 2,
    recommended: 2,
    alt: 1,
    note: '高倍率回血转屏障，单守一路抗压更稳；吃攻速可备选1技三连击',
  },
  夏栎: {
    skills: [
      {
        index: 1,
        name: '大地的慈悲',
        icon: 'skchr_quercu_1',
      },
      {
        index: 2,
        name: '生灵的回响',
        icon: 'skchr_quercu_2',
      },
    ],
    defaultSkill: 2,
    recommended: 2,
    alt: 1,
    note: '攻速提升并为受治疗队友回技力，辅助核心回转；纯挂机奶可选1技永续',
  },
  杰克: {
    skills: [
      {
        index: 1,
        name: '给你一拳！',
        icon: 'skchr_jaksel_1',
      },
      {
        index: 2,
        name: '全神贯注！',
        icon: 'skchr_jaksel_2',
      },
    ],
    defaultSkill: 1,
    recommended: 1,
    note: '3技力自动高倍率重击，配合弱点伤害特质稳定输出；2技停手看脸',
  },
  霜叶: {
    skills: [
      {
        index: 1,
        name: '寒霜枪刃',
        icon: 'skchr_frostl_1',
      },
      {
        index: 2,
        name: '凝冰枪刃',
        icon: 'skchr_frostl_2',
      },
    ],
    defaultSkill: 2,
    recommended: 2,
    alt: 1,
    note: '攻速加成附带减速与束缚，控制覆盖率更高',
  },
  拜松: {
    skills: [
      {
        index: 1,
        name: '防御力强化·γ型',
        icon: 'skcom_def_up_3',
      },
      {
        index: 2,
        name: '深化阵线',
        icon: 'skchr_bison_2',
      },
    ],
    defaultSkill: 1,
    recommended: 2,
    alt: 1,
    note: '嘲讽加防并拐周围队友防御，保护前排核心；需补刀可带1技不停手',
  },
  褐果: {
    skills: [
      {
        index: 1,
        name: '积微成著',
        icon: 'skchr_chnut_1',
      },
      {
        index: 2,
        name: '厚土迸发',
        icon: 'skchr_chnut_2',
      },
    ],
    defaultSkill: 1,
    recommended: 1,
    alt: 2,
    note: '短轴充能瞬发高额元素回复，自动救急更及时',
  },
  烈夏: {
    skills: [
      {
        index: 1,
        name: '迅捷打击·γ型',
        icon: 'skcom_quickattack_3',
      },
      {
        index: 2,
        name: '一呼百应',
        icon: 'skchr_leto_2',
      },
    ],
    defaultSkill: 2,
    recommended: 2,
    alt: 1,
    note: '双目标远程不衰减并联动乌萨斯自治团开技能',
  },
  陨星: {
    skills: [
      {
        index: 1,
        name: '霰射弹头',
        icon: 'skchr_meteo_1',
      },
      {
        index: 2,
        name: '高爆弹头',
        icon: 'skchr_meteo_2',
      },
    ],
    defaultSkill: 1,
    recommended: 1,
    alt: 2,
    note: '4技力攻回高频自动触发，极速叠满【迅捷】【灵巧】开技特质',
    variants: [
      {
        context: '破甲爆发',
        skill: 2,
      },
    ],
  },
  拉普兰德: {
    skills: [
      {
        index: 1,
        name: '日晷',
        icon: 'skchr_whitew_1',
      },
      {
        index: 2,
        name: '狼魂',
        icon: 'skchr_whitew_2',
      },
    ],
    defaultSkill: 2,
    recommended: 2,
    alt: 1,
    note: '自动开启双目标法伤且远程不衰减，兼顾沉默与清杂',
  },
  地灵: {
    skills: [
      {
        index: 1,
        name: '攻击力强化·β型',
        icon: 'skcom_atk_up_2',
      },
      {
        index: 2,
        name: '流沙化',
        icon: 'skchr_skgoat_2',
      },
    ],
    defaultSkill: 1,
    recommended: 2,
    alt: 1,
    note: '大范围群体停顿辅助队友收割叠【莱塔尼亚】；需补伤害可带1技',
  },
  镜匠: {
    skills: [
      {
        index: 1,
        name: '无公差切割',
        icon: 'skchr_caledo_1',
      },
      {
        index: 2,
        name: '“多面镜”',
        icon: 'skchr_caledo_2',
      },
    ],
    defaultSkill: 2,
    recommended: 2,
    alt: 1,
    note: '高额攻血加成与减伤转狂躁，群攻抗线更稳；高压挨打可带1技短轴爆发',
  },
  折光: {
    skills: [
      {
        index: 1,
        name: '镭射穿凿',
        icon: 'skchr_kaitou_1',
      },
      {
        index: 2,
        name: '热处理变色',
        icon: 'skchr_kaitou_2',
      },
    ],
    defaultSkill: 2,
    recommended: 2,
    alt: 1,
    note: '高攻速双目标覆盖面广，配合凋亡体系输出上限更高',
  },
  蓝毒: {
    skills: [
      {
        index: 1,
        name: '二重射击·自动',
        icon: 'skchr_bluep_1',
      },
      {
        index: 2,
        name: '毒液散射',
        icon: 'skchr_bluep_2',
      },
    ],
    defaultSkill: 1,
    recommended: 1,
    alt: 2,
    note: '3技力自动双目标高频射击，吃满【伊比利亚】与骨刺刀加成',
    variants: [
      {
        context: '多目标清杂',
        skill: 2,
      },
    ],
  },
  泡泡: {
    skills: [
      {
        index: 1,
        name: '防御力强化·β型',
        icon: 'skcom_def_up_2',
      },
      {
        index: 2,
        name: '“挨打”',
        icon: 'skchr_bubble_2',
      },
    ],
    defaultSkill: 2,
    recommended: 1,
    alt: 2,
    note: '回转更快且不停手，更容易开出技能叠【萨尔贡】【坚守】层数',
    variants: [
      {
        context: '高压嘲讽抗线',
        skill: 2,
      },
    ],
  },
  莎草: {
    skills: [
      {
        index: 1,
        name: '巧思乍现',
        icon: 'skchr_papyrs_1',
      },
      {
        index: 2,
        name: '临考发挥',
        icon: 'skchr_papyrs_2',
      },
    ],
    defaultSkill: 1,
    recommended: 1,
    alt: 2,
    note: '9技力自动充能高频开技，频繁触发特质给身前核心回技力',
  },
  雪猎: {
    skills: [
      {
        index: 1,
        name: '强力击·β型',
        icon: 'skcom_powerstrike_2',
      },
      {
        index: 2,
        name: '风雪连弩',
        icon: 'skchr_snhunt_2',
      },
    ],
    defaultSkill: 2,
    recommended: 2,
    alt: 1,
    note: '两连击充能瞬发且无装填卡手，吃攻速红利远优于1技',
  },
  砾: {
    skills: [
      {
        index: 1,
        name: '影袭',
        icon: 'skchr_gravel_1',
      },
      {
        index: 2,
        name: '鼠群',
        icon: 'skchr_gravel_2',
      },
    ],
    defaultSkill: 1,
    recommended: 2,
    alt: 1,
    note: '落地高额护盾通吃物法伤害，反复部署叠【卡西米尔】【不屈】更稳',
  },
  复奏: {
    skills: [
      {
        index: 1,
        name: '合奏起拍',
        icon: 'skchr_liesel_1',
      },
      {
        index: 2,
        name: '直到终曲',
        icon: 'skchr_liesel_2',
      },
    ],
    defaultSkill: 2,
    recommended: 2,
    alt: 1,
    note: '13技力短轴三目标范围法伤附带灼烧，清杂效率更高',
  },
  奥斯塔: {
    skills: [
      {
        index: 1,
        name: '迅捷打击·γ型',
        icon: 'skcom_quickattack_3',
      },
      {
        index: 2,
        name: '影钉',
        icon: 'skchr_aosta_2',
      },
    ],
    defaultSkill: 2,
    recommended: 2,
    alt: 1,
    note: '群体束缚控场并翻倍流血天赋；纯吃攻速平A可改1技',
  },
  'Miss.Christine': {
    skills: [
      {
        index: 1,
        name: '自由用餐礼仪',
        icon: 'skchr_christ_1',
      },
      {
        index: 2,
        name: '狂饮之宴',
        icon: 'skchr_christ_2',
      },
    ],
    defaultSkill: 2,
    recommended: 1,
    alt: 2,
    note: '双目标持续挂神经损伤，自动作战索敌比2技定点更稳定',
  },
  哈洛德: {
    skills: [
      {
        index: 1,
        name: '治疗强化·γ型',
        icon: 'skcom_heal_up_3',
      },
      {
        index: 2,
        name: '重症优先',
        icon: 'skchr_harold_2',
      },
    ],
    defaultSkill: 2,
    recommended: 2,
    alt: 1,
    note: '高攻速优先救治元素损伤队友，对抗侵蚀/凋亡/神经特训必备',
  },
  云迹: {
    skills: [
      {
        index: 1,
        name: '紧急升空',
        icon: 'skchr_ctrail_1',
      },
      {
        index: 2,
        name: '掠空飞翎',
        icon: 'skchr_ctrail_2',
      },
    ],
    defaultSkill: 2,
    recommended: 2,
    note: '主动技能17技力快回转，可反复开启吃满特质叠层并双打控空；1技被动无法触发开技叠层',
  },
  蛇屠箱: {
    skills: [
      {
        index: 1,
        name: '防御力强化·β型',
        icon: 'skcom_def_up_2',
      },
      {
        index: 2,
        name: '壳状防御',
        icon: 'skchr_snakek_2',
      },
    ],
    defaultSkill: 2,
    recommended: 2,
    alt: 1,
    note: '阻挡+1配高防自回血，低本纯抗物理怪海最稳',
  },
  波登可: {
    skills: [
      {
        index: 1,
        name: '花香疗法',
        icon: 'skchr_podego_1',
      },
      {
        index: 2,
        name: '孢子扩散',
        icon: 'skchr_podego_2',
      },
    ],
    defaultSkill: 2,
    recommended: 2,
    alt: 1,
    note: '短轴范围停顿+沉默+法伤，打特殊能力敌人效果拔群；缺奶可切1技',
  },
  承曦格雷伊: {
    skills: [
      {
        index: 1,
        name: '迅捷打击·γ型',
        icon: 'skcom_quickattack_3',
      },
      {
        index: 2,
        name: '晨曦信标',
        icon: 'skchr_greyy2_2',
      },
    ],
    defaultSkill: 2,
    recommended: 2,
    alt: 1,
    note: '充能雷电球持续范围法伤与停顿，控场清杂兼顾',
  },
  锡人: {
    skills: [
      {
        index: 1,
        name: '“老科利”',
        icon: 'skchr_tinman_1',
      },
      {
        index: 2,
        name: '“大拉里”',
        icon: 'skchr_tinman_2',
      },
    ],
    defaultSkill: 2,
    recommended: 1,
    alt: 2,
    note: '6技力攻回自动投掷挂25%虚弱与法伤，吃攻速连发不卡手',
    variants: [
      {
        context: '地面群奶续航',
        skill: 2,
      },
    ],
  },
  宴: {
    skills: [
      {
        index: 1,
        name: '分神',
        icon: 'skchr_utage_1',
      },
      {
        index: 2,
        name: '落地斩·破门',
        icon: 'skchr_utage_2',
      },
    ],
    defaultSkill: 2,
    recommended: 2,
    alt: 1,
    note: '落地高攻法伤切敌，作为快活救火或卖牌过渡直接生效',
  },
  渡桥: {
    skills: [
      {
        index: 1,
        name: '遥控解体',
        icon: 'skchr_mitm_1',
      },
      {
        index: 2,
        name: '承压功率',
        icon: 'skchr_mitm_2',
      },
    ],
    defaultSkill: 2,
    recommended: 2,
    alt: 1,
    note: '攻击提升并强化召唤物阻挡抗线，不会像1技直接炸掉阻挡位',
  },
  星极: {
    skills: [
      {
        index: 1,
        name: '星座守护',
        icon: 'skchr_astesi_1',
      },
      {
        index: 2,
        name: '星辉剑',
        icon: 'skchr_astesi_2',
      },
    ],
    defaultSkill: 2,
    recommended: 2,
    alt: 1,
    note: '短轴攻防一体加阻挡变群卫，前中期抗线清怪兼顾',
  },
  瑰盐: {
    skills: [
      {
        index: 1,
        name: '上佳的应急药呀',
        icon: 'skchr_rosesa_1',
      },
      {
        index: 2,
        name: '绝妙的长效药呀',
        icon: 'skchr_rosesa_2',
      },
    ],
    defaultSkill: 2,
    recommended: 2,
    alt: 1,
    note: '缩短间隔并为全范围队友提供30%缓伤，高压防暴毙极佳',
  },
  真理: {
    skills: [
      {
        index: 1,
        name: '专心致志',
        icon: 'skchr_glassb_1',
      },
      {
        index: 2,
        name: '文学风暴',
        icon: 'skchr_glassb_2',
      },
    ],
    defaultSkill: 2,
    recommended: 2,
    alt: 1,
    note: '扩大范围同时打三目标，清杂助攻叠【乌萨斯】击倒层数更稳',
    variants: [
      {
        context: '配奥术打单核',
        skill: 1,
      },
    ],
  },
  铸铁: {
    skills: [
      {
        index: 1,
        name: '生命回复·γ型',
        icon: 'skcom_heal_self_3',
      },
      {
        index: 2,
        name: '破浪回神',
        icon: 'skchr_sidero_2',
      },
    ],
    defaultSkill: 1,
    recommended: 2,
    alt: 1,
    note: '高攻配每秒7%最大生命自回，单兵站场续航强',
  },
  星源: {
    skills: [
      {
        index: 1,
        name: '双端导流',
        icon: 'skchr_halo_1',
      },
      {
        index: 2,
        name: '星束交汇',
        icon: 'skchr_halo_2',
      },
    ],
    defaultSkill: 1,
    recommended: 1,
    alt: 2,
    note: '8技力自动充能双目标四连跳，道中自动清杂不空大',
  },
  安哲拉: {
    skills: [
      {
        index: 1,
        name: '攻击力强化·γ型',
        icon: 'skcom_atk_up_3',
      },
      {
        index: 2,
        name: '阻滞射击战术',
        icon: 'skchr_cuttle_2',
      },
    ],
    defaultSkill: 1,
    recommended: 1,
    alt: 2,
    note: '稳定加攻收残血触发击倒叠【阿戈尔】；2技不打半血以下目标反而不利抢人头',
  },
  截云: {
    skills: [
      {
        index: 1,
        name: '探前路',
        icon: 'skchr_bdhkgt_1',
      },
      {
        index: 2,
        name: '掷旧尘',
        icon: 'skchr_bdhkgt_2',
      },
    ],
    defaultSkill: 1,
    recommended: 2,
    alt: 1,
    note: '攻回短轴投掷飞轮持续范围物伤与减速，控场清杂优秀',
  },
  车尔尼: {
    skills: [
      {
        index: 1,
        name: '纷飞十指',
        icon: 'skchr_pianst_1',
      },
      {
        index: 2,
        name: '曲惊四座',
        icon: 'skchr_pianst_2',
      },
    ],
    defaultSkill: 2,
    recommended: 2,
    alt: 1,
    note: '嘲讽挨打叠高攻并结算范围法伤爆发；纯抗法伤波次可换1技',
  },
  卡涅利安: {
    skills: [
      {
        index: 1,
        name: '沙暴守卫',
        icon: 'skchr_billro_1',
      },
      {
        index: 2,
        name: '沙缚镣锁',
        icon: 'skchr_billro_2',
      },
      {
        index: 3,
        name: '食噬之印',
        icon: 'skchr_billro_3',
      },
    ],
    defaultSkill: 3,
    recommended: 3,
    alt: 2,
    note: '蓄力大范围渐进高攻真群法，清场与打Boss兼顾',
    variants: [
      {
        context: '群体束缚控场',
        skill: 2,
      },
    ],
  },
  乌啾: {
    skills: [
      {
        index: 1,
        name: '火钳秘咒',
        icon: 'skchr_turdus_1',
      },
      {
        index: 2,
        name: '“捉迷藏！”',
        icon: 'skchr_turdus_2',
      },
    ],
    defaultSkill: 2,
    recommended: 1,
    alt: 2,
    note: '加攻速且治疗跳跃+1，持续稳血不自扣生命，配合【聚合】覆盖广',
  },
  海沫: {
    skills: [
      {
        index: 1,
        name: '回首，断舍',
        icon: 'skchr_highmo_1',
      },
      {
        index: 2,
        name: '泡影，殆尽',
        icon: 'skchr_highmo_2',
      },
    ],
    defaultSkill: 1,
    recommended: 1,
    alt: 2,
    note: '3技力攻回二连群攻，完美契合【灵巧】攻速与【奥术】附加伤害',
  },
  旅骨: {
    skills: [
      {
        index: 1,
        name: '触礁',
        icon: 'skchr_hbound_1',
      },
      {
        index: 2,
        name: '座浅',
        icon: 'skchr_hbound_2',
      },
    ],
    defaultSkill: 2,
    recommended: 1,
    alt: 2,
    note: '18技力双充能高频减速法伤，道中泛用；打高重领袖可换2技针对',
  },
  风絮: {
    skills: [
      {
        index: 1,
        name: '何处着',
        icon: 'skchr_taraxa_1',
      },
      {
        index: 2,
        name: '扶风起',
        icon: 'skchr_taraxa_2',
      },
    ],
    defaultSkill: 2,
    recommended: 2,
    alt: 1,
    note: '高倍率群奶溅射，回转快且单口奶量足',
  },
  极光: {
    skills: [
      {
        index: 1,
        name: '固守家园',
        icon: 'skchr_aurora_1',
      },
      {
        index: 2,
        name: '人工降雪',
        icon: 'skchr_aurora_2',
      },
    ],
    defaultSkill: 2,
    recommended: 2,
    alt: 1,
    note: '主动施加寒冷并对冻结目标打出高倍率爆发，契合【谢拉格】体系',
  },
  耶拉: {
    skills: [
      {
        index: 1,
        name: '攻击力强化·γ型',
        icon: 'skcom_atk_up_3',
      },
      {
        index: 2,
        name: '心随意动',
        icon: 'skchr_kjera_2',
      },
    ],
    defaultSkill: 2,
    recommended: 2,
    alt: 1,
    note: '双浮游单元高频索敌并概率挂寒冷，联动【谢拉格】冻结与【奥术】',
  },
  初雪: {
    skills: [
      {
        index: 1,
        name: '传音回响',
        icon: 'skchr_slbell_1',
      },
      {
        index: 2,
        name: '自然震慑',
        icon: 'skchr_slbell_2',
      },
    ],
    defaultSkill: 2,
    recommended: 2,
    alt: 1,
    note: '大范围高额双削（减防减法抗），大幅放大全队物法输出',
  },
  深巡: {
    skills: [
      {
        index: 1,
        name: '侵袭破坏应对',
        icon: 'skchr_udflow_1',
      },
      {
        index: 2,
        name: '行动能力剥夺',
        icon: 'skchr_udflow_2',
      },
    ],
    defaultSkill: 2,
    recommended: 2,
    alt: 1,
    note: '穿透三目标附带停顿与攻速加成，中距离补控清杂更灵活',
  },
  斯卡蒂: {
    skills: [
      {
        index: 1,
        name: '迅捷打击·γ型',
        icon: 'skcom_quickattack_3',
      },
      {
        index: 2,
        name: '跃浪击',
        icon: 'skchr_skadi_2',
      },
      {
        index: 3,
        name: '涌潮悲歌',
        icon: 'skchr_skadi_3',
      },
    ],
    defaultSkill: 2,
    recommended: 2,
    alt: 3,
    note: '落地即享高额攻击加成，契合部署叠【阿戈尔】与快切打法；站场抗压选3技',
  },
  瑕光: {
    skills: [
      {
        index: 1,
        name: '光芒涌动',
        icon: 'skchr_blemsh_1',
      },
      {
        index: 2,
        name: '慑敌辉光',
        icon: 'skchr_blemsh_2',
      },
      {
        index: 3,
        name: '先贤化身',
        icon: 'skchr_blemsh_3',
      },
    ],
    defaultSkill: 3,
    recommended: 3,
    alt: 2,
    note: '攻防一体双伤带单奶，站场综合贡献最高',
    variants: [
      {
        context: '群睡控场配佩佩/群奶',
        skill: 2,
      },
    ],
  },
  忍冬: {
    skills: [
      {
        index: 1,
        name: '小施惩戒',
        icon: 'skchr_vulpis_1',
      },
      {
        index: 2,
        name: '坠刃拷问',
        icon: 'skchr_vulpis_2',
      },
      {
        index: 3,
        name: '隐狐之艺',
        icon: 'skchr_vulpis_3',
      },
    ],
    defaultSkill: 3,
    recommended: 3,
    alt: 1,
    note: '短轴高攻速群攻眩晕带迷彩保命；配华法琳高频开技叠层可选1技',
    variants: [
      {
        context: '高频开技叠层',
        skill: 1,
      },
    ],
  },
  伺夜: {
    skills: [
      {
        index: 1,
        name: '领袖的呼唤',
        icon: 'skchr_vigil_1',
      },
      {
        index: 2,
        name: '领袖的馈赠',
        icon: 'skchr_vigil_2',
      },
      {
        index: 3,
        name: '领袖的尊严',
        icon: 'skchr_vigil_3',
      },
    ],
    defaultSkill: 3,
    recommended: 3,
    alt: 2,
    note: '三连击附带额外法伤，配合特质弱点伤害打高甲领袖输出极高',
  },
  水灯心: {
    skills: [
      {
        index: 1,
        name: '所熟知的',
        icon: 'skchr_brigid_1',
      },
      {
        index: 2,
        name: '可驯服的',
        icon: 'skchr_brigid_2',
      },
    ],
    defaultSkill: 2,
    recommended: 2,
    alt: 1,
    note: '回旋附着四连斩带停顿，单点压制与多段触发兼备',
    variants: [
      {
        context: '高频弹射清杂',
        skill: 1,
      },
    ],
  },
  空弦: {
    skills: [
      {
        index: 1,
        name: '箭矢·散逸',
        icon: 'skchr_archet_1',
      },
      {
        index: 2,
        name: '箭矢·追猎',
        icon: 'skchr_archet_2',
      },
      {
        index: 3,
        name: '箭矢·暴风',
        icon: 'skchr_archet_3',
      },
    ],
    defaultSkill: 3,
    recommended: 1,
    alt: 3,
    note: '4技力攻回四目标散射，全自动高频清杂极吃【精准】【奥术】红利',
    variants: [
      {
        context: '超远双目标打Boss',
        skill: 3,
      },
    ],
  },
  吉星: {
    skills: [
      {
        index: 1,
        name: '欢迎您来！',
        icon: 'skchr_kichi_1',
      },
      {
        index: 2,
        name: '吉星高照！',
        icon: 'skchr_kichi_2',
      },
    ],
    defaultSkill: 2,
    recommended: 2,
    alt: 1,
    note: '循环施加停顿、束缚与晕眩，补充队伍硬控链',
  },
  伊桑: {
    skills: [
      {
        index: 1,
        name: '花式回旋',
        icon: 'skchr_ethan_1',
      },
      {
        index: 2,
        name: '十字悬挂',
        icon: 'skchr_ethan_2',
      },
    ],
    defaultSkill: 2,
    recommended: 2,
    alt: 1,
    note: '短轴翻倍束缚触发率，配合多目标持续控场',
  },
  罗比菈塔: {
    skills: [
      {
        index: 1,
        name: '叙拉古式上妆',
        icon: 'skchr_robrta_1',
      },
      {
        index: 2,
        name: '全自动造型仪',
        icon: 'skchr_robrta_2',
      },
    ],
    defaultSkill: 2,
    recommended: 2,
    alt: 1,
    note: '阻挡+1加防抗线稳健，作为【坚守】前排工具人更耐揍',
  },
  历阵锐枪芬: {
    skills: [
      {
        index: 1,
        name: '贯敌刺枪',
        icon: 'skchr_fang2_1',
      },
      {
        index: 2,
        name: '执守阵线',
        icon: 'skchr_fang2_2',
      },
    ],
    defaultSkill: 2,
    recommended: 2,
    alt: 1,
    note: '落地即享高攻防阻挡+1群攻，契合阵亡接力打法',
  },
  凯瑟琳: {
    skills: [
      {
        index: 1,
        name: '岁月锻打',
        icon: 'skchr_cathy_1',
      },
      {
        index: 2,
        name: '战火淬炼',
        icon: 'skchr_cathy_2',
      },
    ],
    defaultSkill: 2,
    recommended: 2,
    alt: 1,
    note: '持续刷新全队高额屏障，大幅抬升【维多利亚】【坚守】坦度',
  },
  '盟约·辅助干员': {
    skills: [
      {
        index: 1,
        name: '战术咏唱·双型',
        icon: 'skchr_pithst_1',
      },
    ],
    defaultSkill: 1,
    recommended: 1,
    note: '唯一技能，开启后高攻速双目标输出',
  },
  风丸: {
    skills: [
      {
        index: 1,
        name: '纸艺·迅击',
        icon: 'skchr_kazema_1',
      },
      {
        index: 2,
        name: '纸艺·双影',
        icon: 'skchr_kazema_2',
      },
    ],
    defaultSkill: 2,
    recommended: 2,
    alt: 1,
    note: '主动扣血召替身并高攻输出，稳定触发傀儡替换叠【不屈】层数',
  },
  至简: {
    skills: [
      {
        index: 1,
        name: '迅捷打击·γ型',
        icon: 'skcom_quickattack_3',
      },
      {
        index: 2,
        name: '神工意匠',
        icon: 'skchr_malist_2',
      },
    ],
    defaultSkill: 2,
    recommended: 2,
    alt: 1,
    note: '6技力三充能自动二连法伤，高频爆发吃满加成',
  },
  奥尔佳: {
    skills: [
      {
        index: 1,
        name: '交叉施压',
        icon: 'skchr_alga_1',
      },
      {
        index: 2,
        name: '只为我的答案',
        icon: 'skchr_alga_2',
      },
    ],
    defaultSkill: 2,
    recommended: 1,
    alt: 2,
    note: '4技力攻回二连击，配华法琳高频开技极速叠【乌萨斯】【灵巧】层数',
    variants: [
      {
        context: '停顿集火控场',
        skill: 2,
      },
    ],
  },
  青枳: {
    skills: [
      {
        index: 1,
        name: '冲锋号令·γ型',
        icon: 'skcom_charge_cost_3',
      },
      {
        index: 2,
        name: '工程者之愿',
        icon: 'skchr_buildr_2',
      },
    ],
    defaultSkill: 1,
    recommended: 2,
    alt: 1,
    note: '二次开启后永续加攻防站场，省心不掉阻挡',
  },
  诗怀雅: {
    skills: [
      {
        index: 1,
        name: '指挥调度',
        icon: 'skchr_swire_1',
      },
      {
        index: 2,
        name: '协同作战',
        icon: 'skchr_swire_2',
      },
    ],
    defaultSkill: 1,
    recommended: 1,
    alt: 2,
    note: '自回稳定扩大近战增伤光环；2技攻回在后排容易卡技力',
  },
  黑键: {
    skills: [
      {
        index: 1,
        name: '渐快急板',
        icon: 'skchr_ebnhlz_1',
      },
      {
        index: 2,
        name: '荒芜回响',
        icon: 'skchr_ebnhlz_2',
      },
      {
        index: 3,
        name: '寂静之声',
        icon: 'skchr_ebnhlz_3',
      },
    ],
    defaultSkill: 2,
    recommended: 2,
    alt: 3,
    note: '自动铺设残影拖拽群伤清杂，顺畅触发击倒叠【莱塔尼亚】；攻坚单核精英可选3技',
    variants: [
      {
        context: '锁精英/领袖攻坚',
        skill: 3,
      },
    ],
  },
  艾雅法拉: {
    skills: [
      {
        index: 1,
        name: '二重咏唱',
        icon: 'skchr_amgoat_1',
      },
      {
        index: 2,
        name: '点燃',
        icon: 'skchr_amgoat_2',
      },
      {
        index: 3,
        name: '火山',
        icon: 'skchr_amgoat_3',
      },
    ],
    defaultSkill: 3,
    recommended: 3,
    alt: 2,
    note: '火山大范围五目标决战清场，特质自带回技力加速回转',
    variants: [
      {
        context: '高频点燃破法抗清杂',
        skill: 2,
      },
    ],
  },
  赫拉格: {
    skills: [
      {
        index: 1,
        name: '新月',
        icon: 'skchr_helage_1',
      },
      {
        index: 2,
        name: '弦月',
        icon: 'skchr_helage_2',
      },
      {
        index: 3,
        name: '满月',
        icon: 'skchr_helage_3',
      },
    ],
    defaultSkill: 2,
    recommended: 2,
    alt: 1,
    note: '短轴二连击配75%物闪，单守抗压生存最稳；高频触发可用1技',
  },
  维伊: {
    skills: [
      {
        index: 1,
        name: '“自呼号生发”',
        icon: 'skchr_veen_1',
      },
      {
        index: 2,
        name: '“以鲜血洗去”',
        icon: 'skchr_veen_2',
      },
      {
        index: 3,
        name: '“用赤铁铭记”',
        icon: 'skchr_veen_3',
      },
    ],
    defaultSkill: 3,
    recommended: 3,
    alt: 2,
    note: '超高攻速弹射法伤清群怪极快，完美契合【乌萨斯】攻速特质',
  },
  温蒂: {
    skills: [
      {
        index: 1,
        name: '炮管敲击',
        icon: 'skchr_weedy_1',
      },
      {
        index: 2,
        name: '水炮模式',
        icon: 'skchr_weedy_2',
      },
      {
        index: 3,
        name: '液氮大炮',
        icon: 'skchr_weedy_3',
      },
    ],
    defaultSkill: 3,
    recommended: 3,
    alt: 2,
    note: '液氮炮群体法伤大推力附带位移真伤，控场救场上限高',
    variants: [
      {
        context: '挂机永续远程群推',
        skill: 2,
      },
    ],
  },
  流明: {
    skills: [
      {
        index: 1,
        name: '沐雨',
        icon: 'skchr_lumen_1',
      },
      {
        index: 2,
        name: '沛霖',
        icon: 'skchr_lumen_2',
      },
      {
        index: 3,
        name: '灯火不灭',
        icon: 'skchr_lumen_3',
      },
    ],
    defaultSkill: 3,
    recommended: 3,
    alt: 2,
    note: '高攻速常驻奶并精准秒解队友晕眩冻结等控制，全自动容错极高',
  },
  余: {
    skills: [
      {
        index: 1,
        name: '今日做东',
        icon: 'skchr_yu_1',
      },
      {
        index: 2,
        name: '厚礼上宾',
        icon: 'skchr_yu_2',
      },
      {
        index: 3,
        name: '灶里乾坤',
        icon: 'skchr_yu_3',
      },
    ],
    defaultSkill: 3,
    recommended: 3,
    alt: 2,
    note: '全屏火墙赋予全队法伤挂灼燃并拦截敌方弹幕，炎队核心质变技',
    variants: [
      {
        context: '聚怪阻挡抗线',
        skill: 2,
      },
    ],
  },
  森蚺: {
    skills: [
      {
        index: 1,
        name: '轻型挂斧',
        icon: 'skchr_zumama_1',
      },
      {
        index: 2,
        name: '震慑劈砍',
        icon: 'skchr_zumama_2',
      },
      {
        index: 3,
        name: '钢铁意志',
        icon: 'skchr_zumama_3',
      },
    ],
    defaultSkill: 3,
    recommended: 3,
    alt: 2,
    note: '高额攻防阻挡+2自回血硬刚领袖；配佩佩刷晕眩叠层可改2技持续群晕',
    variants: [
      {
        context: '持续群晕配佩佩叠层',
        skill: 2,
      },
    ],
  },
  灵知: {
    skills: [
      {
        index: 1,
        name: '高速思考',
        icon: 'skchr_gnosis_1',
      },
      {
        index: 2,
        name: '零度爆发',
        icon: 'skchr_gnosis_2',
      },
      {
        index: 3,
        name: '失温症',
        icon: 'skchr_gnosis_3',
      },
    ],
    defaultSkill: 2,
    recommended: 2,
    alt: 3,
    note: '7技力超短轴范围寒冷/冻结，高频控场叠【谢拉格】层数最稳',
    variants: [
      {
        context: '延长冻结高额破冰爆发',
        skill: 3,
      },
    ],
  },
  归溟幽灵鲨: {
    skills: [
      {
        index: 1,
        name: '生存的技巧',
        icon: 'skchr_ghost2_1',
      },
      {
        index: 2,
        name: '生存的渴望',
        icon: 'skchr_ghost2_2',
      },
      {
        index: 3,
        name: '生存的重压',
        icon: 'skchr_ghost2_3',
      },
    ],
    defaultSkill: 2,
    recommended: 2,
    alt: 3,
    note: '锁血输出后主动切替身，稳定触发特质给周围【阿戈尔】回5点技力',
  },
  水月: {
    skills: [
      {
        index: 1,
        name: '唤醒',
        icon: 'skchr_mizuki_1',
      },
      {
        index: 2,
        name: '囚徒困境',
        icon: 'skchr_mizuki_2',
      },
      {
        index: 3,
        name: '镜花水月',
        icon: 'skchr_mizuki_3',
      },
    ],
    defaultSkill: 2,
    recommended: 2,
    alt: 1,
    note: '19技力短轴双目标束缚控场；3技目标少于3人会自扣血，自动下易暴毙',
  },
  远牙: {
    skills: [
      {
        index: 1,
        name: '迅捷打击·γ型',
        icon: 'skcom_quickattack_3',
      },
      {
        index: 2,
        name: '同盟支援',
        icon: 'skchr_fartth_2',
      },
      {
        index: 3,
        name: '光羽箭',
        icon: 'skchr_fartth_3',
      },
    ],
    defaultSkill: 2,
    recommended: 2,
    alt: 3,
    note: '+90攻速全图支援被阻挡目标，道中清怪极快；超远直线狙杀可选3技',
  },
  玛恩纳: {
    skills: [
      {
        index: 1,
        name: '未声张的怒火',
        icon: 'skchr_mlynar_1',
      },
      {
        index: 2,
        name: '未宽解的悲哀',
        icon: 'skchr_mlynar_2',
      },
      {
        index: 3,
        name: '未照耀的荣光',
        icon: 'skchr_mlynar_3',
      },
    ],
    defaultSkill: 3,
    recommended: 3,
    alt: 2,
    note: '五目标高额范围真伤附加，卡西米尔绝对主力决战技',
  },
  涤火杰西卡: {
    skills: [
      {
        index: 1,
        name: '坚守阵线',
        icon: 'skchr_jesca2_1',
      },
      {
        index: 2,
        name: '掩蔽护卫',
        icon: 'skchr_jesca2_2',
      },
      {
        index: 3,
        name: '饱和迸射',
        icon: 'skchr_jesca2_3',
      },
    ],
    defaultSkill: 3,
    recommended: 3,
    alt: 1,
    note: '高防盾牌配合高倍率眩晕炮击兼顾抗线与爆发；纯挂机懒人可选1技永续',
  },
  白铁: {
    skills: [
      {
        index: 1,
        name: '极致火力',
        icon: 'skchr_ironmn_1',
      },
      {
        index: 2,
        name: '高效补给',
        icon: 'skchr_ironmn_2',
      },
      {
        index: 3,
        name: '铁钳号·原型机',
        icon: 'skchr_ironmn_3',
      },
    ],
    defaultSkill: 3,
    recommended: 2,
    alt: 3,
    note: '装置持续为队友充技力加速回转；打多段物理配合可换3技',
  },
  斥罪: {
    skills: [
      {
        index: 1,
        name: '一锤定音',
        icon: 'skchr_judge_1',
      },
      {
        index: 2,
        name: '坚心苦修',
        icon: 'skchr_judge_2',
      },
      {
        index: 3,
        name: '披荆斩棘',
        icon: 'skchr_judge_3',
      },
    ],
    defaultSkill: 2,
    recommended: 3,
    alt: 1,
    note: '受回瞬开满额屏障与超高攻击反打，单路抗压战神',
  },
  W: {
    skills: [
      {
        index: 1,
        name: '红桃K',
        icon: 'skchr_cqbw_1',
      },
      {
        index: 2,
        name: '惊吓盒子',
        icon: 'skchr_cqbw_2',
      },
      {
        index: 3,
        name: 'D12',
        icon: 'skchr_cqbw_3',
      },
    ],
    defaultSkill: 2,
    recommended: 3,
    alt: 2,
    note: '锁定高血量目标多颗高伤群晕炸弹，对精英怪海压制力强；道中铺雷可选2技',
  },
  霍尔海雅: {
    skills: [
      {
        index: 1,
        name: '但为求索',
        icon: 'skchr_heyak_1',
      },
      {
        index: 2,
        name: '群星逶迤',
        icon: 'skchr_heyak_2',
      },
      {
        index: 3,
        name: '博览者的狂语',
        icon: 'skchr_heyak_3',
      },
    ],
    defaultSkill: 2,
    recommended: 2,
    alt: 1,
    note: '9连发多段法伤吃满【奥术】附加伤害；配华法琳叠层强烈建议改1技（8技力双充能高频开技）',
    variants: [
      {
        context: '配华法琳高频开技叠层',
        skill: 1,
      },
      {
        context: '大范围旋风清场',
        skill: 3,
      },
    ],
  },
  山: {
    skills: [
      {
        index: 1,
        name: '左勾扫拳',
        icon: 'skchr_f12yin_1',
      },
      {
        index: 2,
        name: '横扫架势',
        icon: 'skchr_f12yin_2',
      },
      {
        index: 3,
        name: '震地碎岩击',
        icon: 'skchr_f12yin_3',
      },
    ],
    defaultSkill: 3,
    recommended: 2,
    alt: 3,
    note: '8技力自动切换永续群攻自回血架势，配合弱点伤害省心站场',
  },
  淬羽赫默: {
    skills: [
      {
        index: 1,
        name: '进取之心',
        icon: 'skchr_slent2_1',
      },
      {
        index: 2,
        name: '俯瞰视界',
        icon: 'skchr_slent2_2',
      },
      {
        index: 3,
        name: '无畏者协议',
        icon: 'skchr_slent2_3',
      },
    ],
    defaultSkill: 3,
    recommended: 3,
    alt: 2,
    note: '长持续全范围增伤加防并提供一次免死锁血，高难防漏怪神技',
  },
  赫德雷: {
    skills: [
      {
        index: 1,
        name: '重锋不熄',
        icon: 'skchr_hodrer_1',
      },
      {
        index: 2,
        name: '余烬重荷',
        icon: 'skchr_hodrer_2',
      },
      {
        index: 3,
        name: '死境硝烟',
        icon: 'skchr_hodrer_3',
      },
    ],
    defaultSkill: 3,
    recommended: 3,
    alt: 2,
    note: '长轴高攻高血附带真伤流血与长晕眩，前排攻坚主力',
  },
  夜莺: {
    skills: [
      {
        index: 1,
        name: '治疗强化·γ型',
        icon: 'skcom_heal_up_3',
      },
      {
        index: 2,
        name: '法术护盾',
        icon: 'skchr_cgbird_2',
      },
      {
        index: 3,
        name: '圣域',
        icon: 'skchr_cgbird_3',
      },
    ],
    defaultSkill: 3,
    recommended: 3,
    alt: 2,
    note: '圣域超大范围高额法抗与法闪，针对法伤领袖对策核心',
    variants: [
      {
        context: '道中常规自动套法盾',
        skill: 2,
      },
    ],
  },
  仇白: {
    skills: [
      {
        index: 1,
        name: '留羽',
        icon: 'skchr_qiubai_1',
      },
      {
        index: 2,
        name: '承影',
        icon: 'skchr_qiubai_2',
      },
      {
        index: 3,
        name: '问雪',
        icon: 'skchr_qiubai_3',
      },
    ],
    defaultSkill: 3,
    recommended: 3,
    alt: 1,
    note: '大范围三目标法伤叠攻速，配合【灵巧】与铃兰/华法琳清场极猛',
    variants: [
      {
        context: '高频束缚控制',
        skill: 1,
      },
    ],
  },
  异客: {
    skills: [
      {
        index: 1,
        name: '电能之触',
        icon: 'skchr_pasngr_1',
      },
      {
        index: 2,
        name: '聚焦指令',
        icon: 'skchr_pasngr_2',
      },
      {
        index: 3,
        name: '辉煌裂片',
        icon: 'skchr_pasngr_3',
      },
    ],
    defaultSkill: 1,
    recommended: 3,
    alt: 1,
    note: '双充能大范围雷暴高频多段法伤，极契合【奥术】体系',
    variants: [
      {
        context: '6技力自动跳跃控场',
        skill: 1,
      },
    ],
  },
  安洁莉娜: {
    skills: [
      {
        index: 1,
        name: '秘杖·速充模式',
        icon: 'skchr_aglina_1',
      },
      {
        index: 2,
        name: '秘杖·微粒模式',
        icon: 'skchr_aglina_2',
      },
      {
        index: 3,
        name: '秘杖·反重力模式',
        icon: 'skchr_aglina_3',
      },
    ],
    defaultSkill: 3,
    recommended: 3,
    alt: 2,
    note: '大范围五目标高伤附带全场失重；打单核吃【奥术】多段可选2技微粒模式',
  },
  华法琳: {
    skills: [
      {
        index: 1,
        name: '紧急包扎',
        icon: 'skchr_bldsk_1',
      },
      {
        index: 2,
        name: '不稳定血浆',
        icon: 'skchr_bldsk_2',
      },
    ],
    defaultSkill: 1,
    recommended: 1,
    alt: 2,
    note: '4技力充能百分比救急奶且不扣队友血，安心做身前叠层拐；单核爆发可改2技加攻',
    variants: [
      {
        context: '拐单核攻击力',
        skill: 2,
      },
    ],
  },
  寒檀: {
    skills: [
      {
        index: 1,
        name: '迅捷打击·γ型',
        icon: 'skcom_quickattack_3',
      },
      {
        index: 2,
        name: '“女巫之泪”',
        icon: 'skchr_sntlla_2',
      },
    ],
    defaultSkill: 2,
    recommended: 2,
    note: '大范围高频冰凌群伤挂寒冷，控场与联动冻结远优于1技',
  },
  纯烬艾雅法拉: {
    skills: [
      {
        index: 1,
        name: '无声润物',
        icon: 'skchr_agoat2_1',
      },
      {
        index: 2,
        name: '云霭荫佑',
        icon: 'skchr_agoat2_2',
      },
      {
        index: 3,
        name: '火山回响',
        icon: 'skchr_agoat2_3',
      },
    ],
    defaultSkill: 3,
    recommended: 1,
    alt: 3,
    note: '暖机后永续双奶并全范围秒回元素损伤，自动挂机最省心',
    variants: [
      {
        context: '全图爆发群奶救场',
        skill: 3,
      },
    ],
  },
  怒潮凛冬: {
    skills: [
      {
        index: 1,
        name: '誓不低头',
        icon: 'skchr_headb2_1',
      },
      {
        index: 2,
        name: '绝不罢休',
        icon: 'skchr_headb2_2',
      },
      {
        index: 3,
        name: '无可抵挡',
        icon: 'skchr_headb2_3',
      },
    ],
    defaultSkill: 2,
    recommended: 2,
    alt: 3,
    note: '二次开启后永续翻倍攻防扩大范围；追求地面爆发锤击可选3技',
  },
  艾丽妮: {
    skills: [
      {
        index: 1,
        name: '起风',
        icon: 'skchr_irene_1',
      },
      {
        index: 2,
        name: '裂潮',
        icon: 'skchr_irene_2',
      },
      {
        index: 3,
        name: '判决',
        icon: 'skchr_irene_3',
      },
    ],
    defaultSkill: 3,
    recommended: 3,
    alt: 1,
    note: '大范围群体浮空接十连轰击，高破甲爆发极强；短轴高频可选1技',
  },
  棘刺: {
    skills: [
      {
        index: 1,
        name: '攻击力强化·γ型',
        icon: 'skcom_atk_up_3',
      },
      {
        index: 2,
        name: '护身尖刺',
        icon: 'skchr_thorns_2',
      },
      {
        index: 3,
        name: '至高之术',
        icon: 'skchr_thorns_3',
      },
    ],
    defaultSkill: 3,
    recommended: 3,
    note: '二次开启后永续远程高攻速输出，【伊比利亚】【奥术】中坚主力',
  },
  黍: {
    skills: [
      {
        index: 1,
        name: '化被草木',
        icon: 'skchr_shu_1',
      },
      {
        index: 2,
        name: '嘉禾盈仓',
        icon: 'skchr_shu_2',
      },
      {
        index: 3,
        name: '离离枯荣',
        icon: 'skchr_shu_3',
      },
    ],
    defaultSkill: 3,
    recommended: 3,
    alt: 1,
    note: '攻奶一体加攻速并通过播种传送留怪，阵地战绝对核心',
  },
  佩佩: {
    skills: [
      {
        index: 1,
        name: '盖戳！',
        icon: 'skchr_pepe_1',
      },
      {
        index: 2,
        name: '阻遏混乱锤',
        icon: 'skchr_pepe_2',
      },
      {
        index: 3,
        name: '时光震荡',
        icon: 'skchr_pepe_3',
      },
    ],
    defaultSkill: 3,
    recommended: 3,
    alt: 1,
    note: '大范围群晕越打越痛，自触发周围眩晕叠【萨尔贡】【灵巧】层数',
    variants: [
      {
        context: '配华法琳6技力极速开技叠层',
        skill: 1,
      },
    ],
  },
  圣聆初雪: {
    skills: [
      {
        index: 1,
        name: '铃音吹雪',
        icon: 'skchr_sbell2_1',
      },
      {
        index: 2,
        name: '霜涛覆岭',
        icon: 'skchr_sbell2_2',
      },
      {
        index: 3,
        name: '群山俯首',
        icon: 'skchr_sbell2_3',
      },
    ],
    defaultSkill: 3,
    recommended: 2,
    alt: 3,
    note: '永续大范围铺雪高频触发冻结，疯狂叠【谢拉格】层数并回技力',
    variants: [
      {
        context: '聚怪破抗决战爆发',
        skill: 3,
      },
      {
        context: '短轴充能推人寒冷',
        skill: 1,
      },
    ],
  },
  凛御银灰: {
    skills: [
      {
        index: 1,
        name: '周旋的谋略',
        icon: 'skchr_svash2_1',
      },
      {
        index: 2,
        name: '御敌的锋锐',
        icon: 'skchr_svash2_2',
      },
      {
        index: 3,
        name: '变革已至',
        icon: 'skchr_svash2_3',
      },
    ],
    defaultSkill: 3,
    recommended: 3,
    alt: 2,
    note: '直线大范围真群攻挂25%脆弱并反隐；纯谢拉格高频补寒冷可带2技',
    variants: [
      {
        context: '17技力短轴寒冷反隐',
        skill: 2,
      },
    ],
  },
  歌蕾蒂娅: {
    skills: [
      {
        index: 1,
        name: '缺水的大洋裂断',
        icon: 'skchr_glady_1',
      },
      {
        index: 2,
        name: '缺水的掌握怒海',
        icon: 'skchr_glady_2',
      },
      {
        index: 3,
        name: '缺水的碎漩狂舞',
        icon: 'skchr_glady_3',
      },
    ],
    defaultSkill: 3,
    recommended: 3,
    alt: 1,
    note: '聚怪束缚龙卷风群体控制与法伤，配合阿戈尔阵线聚歼怪海',
    variants: [
      {
        context: '短轴高频拉人',
        skill: 1,
      },
    ],
  },
  乌尔比安: {
    skills: [
      {
        index: 1,
        name: '必须促成的接触',
        icon: 'skchr_ulpia_1',
      },
      {
        index: 2,
        name: '必须维系的界限',
        icon: 'skchr_ulpia_2',
      },
      {
        index: 3,
        name: '必须开辟的通路',
        icon: 'skchr_ulpia_3',
      },
    ],
    defaultSkill: 3,
    recommended: 2,
    alt: 3,
    note: '永续高攻高血阻挡+1稳守吞噬阵位；3技爆发高但自动位移易脱离原站位',
    variants: [
      {
        context: '砸锚群晕爆发（注意位移）',
        skill: 3,
      },
    ],
  },
  薇薇安娜: {
    skills: [
      {
        index: 1,
        name: '光影迅捷剑',
        icon: 'skchr_vvana_1',
      },
      {
        index: 2,
        name: '烛燃影息',
        icon: 'skchr_vvana_2',
      },
      {
        index: 3,
        name: '“明灭”',
        icon: 'skchr_vvana_3',
      },
    ],
    defaultSkill: 3,
    recommended: 3,
    alt: 2,
    note: '二次开启后射程加长三连击锁精英，多段法伤极契合【奥术】与灼燃',
  },
  铃兰: {
    skills: [
      {
        index: 1,
        name: '全力以赴',
        icon: 'skchr_lisa_1',
      },
      {
        index: 2,
        name: '儿时的舞乐',
        icon: 'skchr_lisa_2',
      },
      {
        index: 3,
        name: '狐火渺然',
        icon: 'skchr_lisa_3',
      },
    ],
    defaultSkill: 3,
    recommended: 3,
    alt: 2,
    note: '超大范围群体停顿、脆弱增伤与群奶，决战压制与保排一体',
    variants: [
      {
        context: '挂机永续双目标停顿',
        skill: 2,
      },
    ],
  },
  贝洛内: {
    skills: [
      {
        index: 1,
        name: '家主的余裕',
        icon: 'skchr_demetr_1',
      },
      {
        index: 2,
        name: '军师的手段',
        icon: 'skchr_demetr_2',
      },
      {
        index: 3,
        name: '清算',
        icon: 'skchr_demetr_3',
      },
    ],
    defaultSkill: 2,
    recommended: 2,
    alt: 3,
    note: '三目标高频削甲叠满持续停顿，且不会像3技自动位移乱跑脱奶',
    variants: [
      {
        context: '锁血位移单切精英',
        skill: 3,
      },
    ],
  },
  '维娜·维多利亚': {
    skills: [
      {
        index: 1,
        name: '重铸晖光',
        icon: 'skchr_siege2_1',
      },
      {
        index: 2,
        name: '进赴故土',
        icon: 'skchr_siege2_2',
      },
      {
        index: 3,
        name: '俱以我之名',
        icon: 'skchr_siege2_3',
      },
    ],
    defaultSkill: 3,
    recommended: 3,
    alt: 2,
    note: '召唤盟誓多目标高额真实伤害，攻坚高双抗领袖核心',
    variants: [
      {
        context: '永续站场省心输出',
        skill: 2,
      },
    ],
  },
  迷迭香: {
    skills: [
      {
        index: 1,
        name: '思维膨大',
        icon: 'skchr_rosmon_1',
      },
      {
        index: 2,
        name: '末梢阻断',
        icon: 'skchr_rosmon_2',
      },
      {
        index: 3,
        name: '“如你所愿”',
        icon: 'skchr_rosmon_3',
      },
    ],
    defaultSkill: 2,
    recommended: 3,
    alt: 2,
    note: '空投双战术装备阻挡减防眩晕并高速双打，阵地控制与物理输出兼备',
    variants: [
      {
        context: '大范围余震眩晕清杂',
        skill: 2,
      },
    ],
  },
  隐德来希: {
    skills: [
      {
        index: 1,
        name: '玫影觅迹',
        icon: 'skchr_etlchi_1',
      },
      {
        index: 2,
        name: '绯红壁合',
        icon: 'skchr_etlchi_2',
      },
      {
        index: 3,
        name: '灵与欲的惜别',
        icon: 'skchr_etlchi_3',
      },
    ],
    defaultSkill: 3,
    recommended: 3,
    alt: 2,
    note: '高攻速大范围召唤心烛双倍穿刺扣血，对高血量精英与Boss杀伤极快',
  },
  塞雷娅: {
    skills: [
      {
        index: 1,
        name: '急救',
        icon: 'skchr_demkni_1',
      },
      {
        index: 2,
        name: '药物配置',
        icon: 'skchr_demkni_2',
      },
      {
        index: 3,
        name: '钙质化',
        icon: 'skchr_demkni_3',
      },
    ],
    defaultSkill: 1,
    recommended: 2,
    alt: 3,
    note: '8技力自动大范围群奶，前排稳血零空窗；法系爆发队可改3技钙质化增伤减速',
    variants: [
      {
        context: '法伤增幅与大范围减速',
        skill: 3,
      },
      {
        context: '高压单点急救',
        skill: 1,
      },
    ],
  },
  溯光星源: {
    skills: [
      {
        index: 1,
        name: '星图闪烁',
        icon: 'skchr_halo2_1',
      },
      {
        index: 2,
        name: '星束引力',
        icon: 'skchr_halo2_2',
      },
      {
        index: 3,
        name: '并流连锁',
        icon: 'skchr_halo2_3',
      },
    ],
    defaultSkill: 3,
    recommended: 3,
    alt: 2,
    note: '大范围双目标锁定互相传导法伤，配合【奥术】【迅捷】清场效率极高',
  },
  老鲤: {
    skills: [
      {
        index: 1,
        name: '小惩大诫',
        icon: 'skchr_lmlee_1',
      },
      {
        index: 2,
        name: '驱凶辟邪',
        icon: 'skchr_lmlee_2',
      },
      {
        index: 3,
        name: '贵客盈门',
        icon: 'skchr_lmlee_3',
      },
    ],
    defaultSkill: 2,
    recommended: 3,
    alt: 2,
    note: '永续攻防加成推开周围杂兵并高闪避嘲讽，单人稳控路口',
  },
  Mon3tr: {
    skills: [
      {
        index: 1,
        name: '策略：超压链接',
        icon: 'skchr_monstr_1',
      },
      {
        index: 2,
        name: '策略：超负荷',
        icon: 'skchr_monstr_2',
      },
      {
        index: 3,
        name: '策略：熔毁',
        icon: 'skchr_monstr_3',
      },
    ],
    defaultSkill: 3,
    recommended: 3,
    alt: 2,
    note: '位移至重构体化身真伤群攻巨坦自回血；纯留高台做攻速链奶可选2技或1技',
    variants: [
      {
        context: '高台治疗链拐队友',
        skill: 2,
      },
    ],
  },
  可露希尔: {
    skills: [
      {
        index: 1,
        name: '递归策略',
        icon: 'skchr_closur_1',
      },
      {
        index: 2,
        name: '模型扩展',
        icon: 'skchr_closur_2',
      },
      {
        index: 3,
        name: 'Q.E.D.',
        icon: 'skchr_closur_3',
      },
    ],
    defaultSkill: 3,
    recommended: 3,
    alt: 2,
    note: '锁定自身与援军范围高伤叠加迟钝；需强化援军阻挡抗线可选2技',
  },
  鸿雪: {
    skills: [
      {
        index: 1,
        name: '抑扬格',
        icon: 'skchr_bgsnow_1',
      },
      {
        index: 2,
        name: '点题',
        icon: 'skchr_bgsnow_2',
      },
      {
        index: 3,
        name: '锐笔速写',
        icon: 'skchr_bgsnow_3',
      },
    ],
    defaultSkill: 2,
    recommended: 3,
    alt: 2,
    note: '大范围高频高倍率物理点杀领袖核心；需频繁开技叠【萨尔贡】【精准】可换2技',
    variants: [
      {
        context: '10技力充能高频开技叠层',
        skill: 2,
      },
    ],
  },
  焰尾: {
    skills: [
      {
        index: 1,
        name: '迅敏直觉',
        icon: 'skchr_flamtl_1',
      },
      {
        index: 2,
        name: '“红松林”',
        icon: 'skchr_flamtl_2',
      },
      {
        index: 3,
        name: '焰心',
        icon: 'skchr_flamtl_3',
      },
    ],
    defaultSkill: 3,
    recommended: 3,
    alt: 2,
    note: '19技力短轴阻挡+1配80%双闪避与高攻速，前排抗压回转极快',
  },
  冻河: {
    skills: [
      {
        index: 1,
        name: '一无所有之人',
        icon: 'skchr_tocka_1',
      },
      {
        index: 2,
        name: '意欲呼啸之心',
        icon: 'skchr_tocka_2',
      },
      {
        index: 3,
        name: '踽踽独行之春',
        icon: 'skchr_tocka_3',
      },
    ],
    defaultSkill: 3,
    recommended: 3,
    alt: 1,
    note: '25技力短轴四目标群晕高伤并联动队友；高压保排或配华法琳可选1技触发屏障眩晕',
    variants: [
      {
        context: '全自动套盾反晕保前排',
        skill: 1,
      },
    ],
  },
  阿米娅: {
    skills: [
      {
        index: 1,
        name: '哀恸共情',
        icon: 'skchr_amiya3_1',
      },
      {
        index: 2,
        name: '慈悲愿景',
        icon: 'skchr_amiya3_2',
      },
    ],
    defaultSkill: 2,
    recommended: 1,
    alt: 2,
    note: '默认升变医疗形态：2技整场限开1次，道中持久战推荐改1技循环攻速群奶（亦可在调配处切近卫/术师形态）',
    variants: [
      {
        context: '单波次决战真伤爆发（限1次）',
        skill: 2,
      },
    ],
  },
  引星棘刺: {
    skills: [
      {
        index: 1,
        name: '度算浪波',
        icon: 'skchr_thorn2_1',
      },
      {
        index: 2,
        name: '解构涌潮',
        icon: 'skchr_thorn2_2',
      },
      {
        index: 3,
        name: '“我的海疆”',
        icon: 'skchr_thorn2_3',
      },
    ],
    defaultSkill: 2,
    recommended: 2,
    alt: 1,
    note: '移动炼金单元兼顾大范围持续法伤与群奶；纯高频奶盾可选1技',
    variants: [
      {
        context: '6技力自动加防群奶',
        skill: 1,
      },
      {
        context: '大范围双削打Boss',
        skill: 3,
      },
    ],
  },
  烛煌: {
    skills: [
      {
        index: 1,
        name: '炙手之援',
        icon: 'skchr_blaze2_1',
      },
      {
        index: 2,
        name: '沸血燎原',
        icon: 'skchr_blaze2_2',
      },
      {
        index: 3,
        name: '众恶的焚场',
        icon: 'skchr_blaze2_3',
      },
    ],
    defaultSkill: 3,
    recommended: 3,
    alt: 2,
    note: '群体高频攻击引爆灼燃附加高额元素伤；纯道中铺火减速清杂可选2技',
    variants: [
      {
        context: '道中常驻铺火减速',
        skill: 2,
      },
    ],
  },
  浊心斯卡蒂: {
    skills: [
      {
        index: 1,
        name: '同归殊途之吟',
        icon: 'skchr_skadi2_1',
      },
      {
        index: 2,
        name: '同葬无光之愿',
        icon: 'skchr_skadi2_2',
      },
      {
        index: 3,
        name: '"潮涌，潮枯"',
        icon: 'skchr_skadi2_3',
      },
    ],
    defaultSkill: 3,
    recommended: 3,
    alt: 2,
    note: '80%攻击力巨额鼓舞配范围真实伤害，决战爆发首选；纯挂机稳血可选2技永续鼓舞',
    variants: [
      {
        context: '永续攻防鼓舞挂机',
        skill: 2,
      },
    ],
  },
  克莱门莎: {
    skills: [
      {
        index: 1,
        name: '冲蚀',
        icon: 'skchr_clemnt_1',
      },
      {
        index: 2,
        name: '风暴潮',
        icon: 'skchr_clemnt_2',
      },
      {
        index: 3,
        name: '与海为敌',
        icon: 'skchr_clemnt_3',
      },
    ],
    defaultSkill: 2,
    recommended: 2,
    alt: 3,
    note: '20技力短轴高攻速六目标群伤并推聚地面怪海；打侵蚀爆发联动可选3技',
    variants: [
      {
        context: '配合侵蚀爆发收割',
        skill: 3,
      },
    ],
  },
  耀骑士临光: {
    skills: [
      {
        index: 1,
        name: '灿焰长刃',
        icon: 'skchr_nearl2_1',
      },
      {
        index: 2,
        name: '逐夜烁光',
        icon: 'skchr_nearl2_2',
      },
      {
        index: 3,
        name: '耀阳颔首',
        icon: 'skchr_nearl2_3',
      },
    ],
    defaultSkill: 3,
    recommended: 3,
    alt: 2,
    note: '召唤耀阳阻挡眩晕并打高额真伤；走不占部署位快切叠层可带2技',
    variants: [
      {
        context: '不占部署位落地快切',
        skill: 2,
      },
    ],
  },
  荒芜拉普兰德: {
    skills: [
      {
        index: 1,
        name: '慵怠者悲鸣',
        icon: 'skchr_whitw2_1',
      },
      {
        index: 2,
        name: '逐猎狂飙',
        icon: 'skchr_whitw2_2',
      },
      {
        index: 3,
        name: '终幕·浩劫',
        icon: 'skchr_whitw2_3',
      },
    ],
    defaultSkill: 3,
    recommended: 3,
    alt: 2,
    note: '全图追猎浮游单元持续范围法伤与恐惧控场，清杂叠【叙拉古】极快',
  },
  酒神: {
    skills: [
      {
        index: 1,
        name: '暗夜回声',
        icon: 'skchr_phatm2_1',
      },
      {
        index: 2,
        name: '群体性谵妄',
        icon: 'skchr_phatm2_2',
      },
      {
        index: 3,
        name: '空剧场',
        icon: 'skchr_phatm2_3',
      },
    ],
    defaultSkill: 3,
    recommended: 3,
    alt: 2,
    note: '大范围持续挂神经损伤引爆控杀一体；需猫咪诱导精英怪聚怪可选2技',
    variants: [
      {
        context: '诱导聚怪持续软控',
        skill: 2,
      },
    ],
  },
  逻各斯: {
    skills: [
      {
        index: 1,
        name: '殁亡',
        icon: 'skchr_logos_1',
      },
      {
        index: 2,
        name: '提喻',
        icon: 'skchr_logos_2',
      },
      {
        index: 3,
        name: '延异视阈',
        icon: 'skchr_logos_3',
      },
    ],
    defaultSkill: 3,
    recommended: 3,
    alt: 1,
    note: '三目标超高法伤并清除敌方弹幕，攻坚全能核心；纯道中清小怪海可带1技永续斩杀传导',
    variants: [
      {
        context: '永续斩杀传导清杂',
        skill: 1,
      },
    ],
  },
  真言: {
    skills: [
      {
        index: 1,
        name: '共鸣溃缩',
        icon: 'skchr_mantra_1',
      },
      {
        index: 2,
        name: '意识联协',
        icon: 'skchr_mantra_2',
      },
      {
        index: 3,
        name: '无言为真',
        icon: 'skchr_mantra_3',
      },
    ],
    defaultSkill: 3,
    recommended: 3,
    alt: 2,
    note: '大范围反隐、麻痹减半并联动队友开技叠麻痹与神经爆发，萨尔贡终盘大核',
  },
  妮芙: {
    skills: [
      {
        index: 1,
        name: '笞心击',
        icon: 'skchr_nymph_1',
      },
      {
        index: 2,
        name: '怵然震爆',
        icon: 'skchr_nymph_2',
      },
      {
        index: 3,
        name: '心防溃决',
        icon: 'skchr_nymph_3',
      },
    ],
    defaultSkill: 2,
    recommended: 2,
    alt: 3,
    note: '14技力短轴溅射恐惧5秒，高频触发特质叠满【迅捷】层数；配凋亡队友打元素真伤选3技',
    variants: [
      {
        context: '配合凋亡爆发打双目标元素伤',
        skill: 3,
      },
    ],
  },
  遥: {
    skills: [
      {
        index: 1,
        name: '夜啼彩羽',
        icon: 'skchr_haruka_1',
      },
      {
        index: 2,
        name: '幽隙栖萤',
        icon: 'skchr_haruka_2',
      },
      {
        index: 3,
        name: '夏末游鳞',
        icon: 'skchr_haruka_3',
      },
    ],
    defaultSkill: 2,
    recommended: 2,
    alt: 3,
    note: '二次开启后永续多目标治疗并转高额周围法伤，挂机攻防一体',
    variants: [
      {
        context: '高庇护浮空控场决战',
        skill: 3,
      },
    ],
  },
  魔王: {
    skills: [
      {
        index: 1,
        name: '往昔萦绕身旁',
        icon: 'skchr_cetsyr_1',
      },
      {
        index: 2,
        name: '明日渺远不及',
        icon: 'skchr_cetsyr_2',
      },
      {
        index: 3,
        name: '编织重构现世',
        icon: 'skchr_cetsyr_3',
      },
    ],
    defaultSkill: 3,
    recommended: 2,
    alt: 3,
    note: '10秒快初动提供80%攻击鼓舞与微尘伤害；3技初动慢且均摊生命在自动下易连坐减员',
  },
  史尔特尔: {
    skills: [
      {
        index: 1,
        name: '烈焰魔剑',
        icon: 'skchr_surtr_1',
      },
      {
        index: 2,
        name: '熔核巨影',
        icon: 'skchr_surtr_2',
      },
      {
        index: 3,
        name: '黄昏',
        icon: 'skchr_surtr_3',
      },
    ],
    defaultSkill: 3,
    recommended: 3,
    alt: 2,
    note: '8秒极速拔剑高攻多目标锁血强杀领袖与精英，自动作战稳定触发',
  },
  锏: {
    skills: [
      {
        index: 1,
        name: '纯粹的武力',
        icon: 'skchr_blkkgt_1',
      },
      {
        index: 2,
        name: '无声的嘲笑',
        icon: 'skchr_blkkgt_2',
      },
      {
        index: 3,
        name: '归于宁静',
        icon: 'skchr_blkkgt_3',
      },
    ],
    defaultSkill: 3,
    recommended: 3,
    alt: 2,
    note: '十连大范围高伤无视闪避并聚怪，短回转物理清场与攻坚天花板',
  },
  机械师: {
    skills: [
      {
        index: 1,
        name: '聚类分析',
        icon: 'skchr_mcnist_1',
      },
      {
        index: 2,
        name: '协防术式',
        icon: 'skchr_mcnist_2',
      },
      {
        index: 3,
        name: '工程学十字星',
        icon: 'skchr_mcnist_3',
      },
    ],
    defaultSkill: 3,
    recommended: 3,
    alt: 1,
    note: '十字大范围高额法伤联动召唤物冲锋控场，兼顾阻挡与远程轰炸',
  },
  塔露拉: {
    skills: [
      {
        index: 1,
        name: '照霎白夜',
        icon: 'skchr_oxi_1',
      },
      {
        index: 2,
        name: '阂断骤雪',
        icon: 'skchr_oxi_2',
      },
      {
        index: 3,
        name: '日冕重烈',
        icon: 'skchr_oxi_3',
      },
    ],
    defaultSkill: 3,
    recommended: 3,
    alt: 1,
    note: '五排全屏簇火轰炸引爆灼燃；走【乌萨斯】配华法琳/妮芙叠层可改1技（8技力高伤恐惧）',
    variants: [
      {
        context: '8技力短轴范围高伤恐惧叠层',
        skill: 1,
      },
    ],
  },
  夕: {
    skills: [
      {
        index: 1,
        name: '工笔入化',
        icon: 'skchr_dusk_1',
      },
      {
        index: 2,
        name: '泼墨淋漓',
        icon: 'skchr_dusk_2',
      },
      {
        index: 3,
        name: '写意胜形',
        icon: 'skchr_dusk_3',
      },
    ],
    defaultSkill: 2,
    recommended: 3,
    alt: 2,
    note: '召唤小自在群法溅射并持续刷新阻挡骗伤，拖延高压怪海极强',
    variants: [
      {
        context: '中短轴全范围收残血',
        skill: 2,
      },
    ],
  },
  蕾缪安: {
    skills: [
      {
        index: 1,
        name: '重逢问候',
        icon: 'skchr_lemuen_1',
      },
      {
        index: 2,
        name: '归乡邀约',
        icon: 'skchr_lemuen_2',
      },
      {
        index: 3,
        name: '礼炮·强制追思',
        icon: 'skchr_lemuen_3',
      },
    ],
    defaultSkill: 3,
    recommended: 2,
    alt: 3,
    note: '高攻速锁定狙杀精英与领袖且高破甲不卡手；大范围定点轰炸群怪可选3技',
    variants: [
      {
        context: '多目标锁定范围轰炸',
        skill: 3,
      },
      {
        context: '攻回双目标平铺',
        skill: 1,
      },
    ],
  },
  缪尔赛思: {
    skills: [
      {
        index: 1,
        name: '渐进性润化',
        icon: 'skchr_mlyss_1',
      },
      {
        index: 2,
        name: '生态耦合',
        icon: 'skchr_mlyss_2',
      },
      {
        index: 3,
        name: '浅层非熵适应',
        icon: 'skchr_mlyss_3',
      },
    ],
    defaultSkill: 3,
    recommended: 3,
    alt: 2,
    note: '远程流形多连击束缚控场、近战流形聚怪持续眩晕，复制核心上限极高',
  },
  帕拉斯: {
    skills: [
      {
        index: 1,
        name: '胜利的连击',
        icon: 'skchr_pallas_1',
      },
      {
        index: 2,
        name: '信念的长鞭',
        icon: 'skchr_pallas_2',
      },
      {
        index: 3,
        name: '英勇的祝福',
        icon: 'skchr_pallas_3',
      },
    ],
    defaultSkill: 3,
    recommended: 3,
    alt: 1,
    note: '三目标高伤并巨幅强化身前近战干员攻防与阻挡；自身吃攻速打多段可选1技',
  },
  矩: {
    skills: [
      {
        index: 1,
        name: '良弓难张',
        icon: 'skchr_ju_1',
      },
      {
        index: 2,
        name: '良翼难乘',
        icon: 'skchr_ju_2',
      },
    ],
    defaultSkill: 2,
    recommended: 2,
    alt: 1,
    note: '双目标加攻并附带半血斩杀追击，对空清杂覆盖更广',
  },
  乌有: {
    skills: [
      {
        index: 1,
        name: '知难而退',
        icon: 'skchr_nothin_1',
      },
      {
        index: 2,
        name: '阴晴圆缺',
        icon: 'skchr_nothin_2',
      },
    ],
    defaultSkill: 2,
    recommended: 2,
    alt: 1,
    note: '5技力开启永续常驻增益（减敌攻速/加攻速/闪避阻挡+1），站场无需操作',
  },
  阿: {
    skills: [
      {
        index: 1,
        name: '快速射击',
        icon: 'skchr_haak_1',
      },
      {
        index: 2,
        name: '爆发剂·γ型',
        icon: 'skchr_haak_2',
      },
      {
        index: 3,
        name: '爆发剂·榴莲味',
        icon: 'skchr_haak_3',
      },
    ],
    recommended: 3,
    alt: 1,
    note: '榴莲针大幅拐前方高防队友攻速与攻击；注意身前脆皮会被友伤击倒，求稳纯输出带1技',
    variants: [
      {
        context: '不伤队友纯自身高攻速',
        skill: 1,
      },
    ],
  },
  艾拉: {
    skills: [
      {
        index: 1,
        name: '眩目阻滞',
        icon: 'skchr_ela_1',
      },
      {
        index: 2,
        name: '震荡坚守',
        icon: 'skchr_ela_2',
      },
      {
        index: 3,
        name: '“博萨克风暴”',
        icon: 'skchr_ela_3',
      },
    ],
    recommended: 3,
    alt: 2,
    note: '陷阱群体停顿挂25%脆弱，配合40发高攻速弹药物理爆发极高',
  },
  阿斯卡纶: {
    skills: [
      {
        index: 1,
        name: '追袭',
        icon: 'skchr_ascln_1',
      },
      {
        index: 2,
        name: '恩赐',
        icon: 'skchr_ascln_2',
      },
      {
        index: 3,
        name: '降临',
        icon: 'skchr_ascln_3',
      },
    ],
    recommended: 2,
    alt: 3,
    note: '24技力快回转高伤减速并传染叠层，道中清杂压制力极稳',
    variants: [
      {
        context: '大范围降命中自回抗压',
        skill: 3,
      },
    ],
  },
  百炼嘉维尔: {
    skills: [
      {
        index: 1,
        name: '精准痛击',
        icon: 'skchr_gvial2_1',
      },
      {
        index: 2,
        name: '链锯强袭',
        icon: 'skchr_gvial2_2',
      },
      {
        index: 3,
        name: '丛林之魂',
        icon: 'skchr_gvial2_3',
      },
    ],
    recommended: 2,
    alt: 3,
    note: '大范围群攻加防并拖拽聚怪，道中省心；高压短轴硬抗阻挡选3技',
  },
  陈: {
    skills: [
      {
        index: 1,
        name: '鞘击',
        icon: 'skchr_chen_1',
      },
      {
        index: 2,
        name: '赤霄·拔刀',
        icon: 'skchr_chen_2',
      },
      {
        index: 3,
        name: '赤霄·绝影',
        icon: 'skchr_chen_3',
      },
    ],
    recommended: 2,
    alt: 3,
    note: '拔刀混伤群攻清波次干脆；单切高血精英控制可选3技绝影',
  },
  澄闪: {
    skills: [
      {
        index: 1,
        name: '火花四溅',
        icon: 'skchr_gdglow_1',
      },
      {
        index: 2,
        name: '电流翻涌',
        icon: 'skchr_gdglow_2',
      },
      {
        index: 3,
        name: '澄净闪耀',
        icon: 'skchr_gdglow_3',
      },
    ],
    recommended: 3,
    alt: 2,
    note: '全图双浮游索敌停顿自爆，不挑站位通吃全场；长线省心挂机可选2技永续',
    variants: [
      {
        context: '暖机后永续扩距锁敌',
        skill: 2,
      },
    ],
  },
  赤刃明霄陈: {
    skills: [
      {
        index: 1,
        name: '赤霄·奔夜',
        icon: 'skchr_chen3_1',
      },
      {
        index: 2,
        name: '赤霄·绝影-驰',
        icon: 'skchr_chen3_2',
      },
      {
        index: 3,
        name: '赤霄·天喟',
        icon: 'skchr_chen3_3',
      },
    ],
    recommended: 3,
    alt: 2,
    note: '开局剑气削血接大范围三目标三连法伤，清场与攻坚Boss俱佳',
  },
  重岳: {
    skills: [
      {
        index: 1,
        name: '冲盈',
        icon: 'skchr_chyue_1',
      },
      {
        index: 2,
        name: '拂尘',
        icon: 'skchr_chyue_2',
      },
      {
        index: 3,
        name: '我无',
        icon: 'skchr_chyue_3',
      },
    ],
    recommended: 3,
    alt: 1,
    note: '暖机后变自动释放大范围二连群攻，配合攻速加成输出极恐怖（注意攻回需接敌启动）',
  },
  嵯峨: {
    skills: [
      {
        index: 1,
        name: '冲锋号令·γ型',
        icon: 'skcom_charge_cost_3',
      },
      {
        index: 2,
        name: '除恶',
        icon: 'skchr_saga_2',
      },
      {
        index: 3,
        name: '怒目',
        icon: 'skchr_saga_3',
      },
    ],
    recommended: 2,
    alt: 3,
    note: '短轴充能十字群伤收割重伤；需持续阻挡群攻回费可选3技',
  },
  电弧: {
    skills: [
      {
        index: 1,
        name: '律动线',
        icon: 'skchr_radian_1',
      },
      {
        index: 2,
        name: '环形鳞地',
        icon: 'skchr_radian_2',
      },
      {
        index: 3,
        name: '手牵手',
        icon: 'skchr_radian_3',
      },
    ],
    recommended: 3,
    alt: 2,
    note: '远程召唤物协同输出附带停顿与脆弱，法系辅助与输出兼顾',
  },
  多萝西: {
    skills: [
      {
        index: 1,
        name: '危险目标清除',
        icon: 'skchr_doroth_1',
      },
      {
        index: 2,
        name: '流沙区域生成',
        icon: 'skchr_doroth_2',
      },
      {
        index: 3,
        name: '高速共振排障',
        icon: 'skchr_doroth_3',
      },
    ],
    recommended: 3,
    alt: 2,
    note: '自动补陷阱造成大范围高伤法术连环共振停顿；需单点长束缚留怪可选2技',
  },
  菲亚梅塔: {
    skills: [
      {
        index: 1,
        name: '“你须直面”',
        icon: 'skchr_phenxi_1',
      },
      {
        index: 2,
        name: '“你须愧悔”',
        icon: 'skchr_phenxi_2',
      },
      {
        index: 3,
        name: '“你须偿还”',
        icon: 'skchr_phenxi_3',
      },
    ],
    recommended: 3,
    alt: 2,
    note: '永续固定炮台大范围高倍率轰炸，摆好射程落点即可全自动洗地',
    variants: [
      {
        context: '短轴直线灼痕爆发',
        skill: 2,
      },
    ],
  },
  丰川祥子: {
    skills: [
      {
        index: 1,
        name: '新月的苏醒',
        icon: 'skchr_oblvns_1',
      },
      {
        index: 2,
        name: '满月的舞会',
        icon: 'skchr_oblvns_2',
      },
      {
        index: 3,
        name: '残月的余响',
        icon: 'skchr_oblvns_3',
      },
    ],
    recommended: 3,
    alt: 2,
    note: '大范围双音色四音符自动索敌高双抗目标，混伤输出全面',
  },
  风笛: {
    skills: [
      {
        index: 1,
        name: '迅捷打击·γ型',
        icon: 'skcom_quickattack_3',
      },
      {
        index: 2,
        name: '高效冲击',
        icon: 'skchr_bpipe_2',
      },
      {
        index: 3,
        name: '闭膛连发',
        icon: 'skchr_bpipe_3',
      },
    ],
    recommended: 3,
    alt: 2,
    note: '三连击攻防一体阻挡+1攻坚精英；低费自动短轴清杂可选2技充能',
  },
  国度: {
    skills: [
      {
        index: 1,
        name: '停步',
        icon: 'skchr_dminon_1',
      },
      {
        index: 2,
        name: '受戮',
        icon: 'skchr_dminon_2',
      },
      {
        index: 3,
        name: '无人的国度',
        icon: 'skchr_dminon_3',
      },
    ],
    recommended: 3,
    alt: 2,
    note: '大范围全打国度内敌人并受击扩散反伤，阵地铺开后清场极强',
    variants: [
      {
        context: '永续反闪避扩距',
        skill: 2,
      },
    ],
  },
  号角: {
    skills: [
      {
        index: 1,
        name: '照明榴弹',
        icon: 'skchr_horn_1',
      },
      {
        index: 2,
        name: '暴风号令',
        icon: 'skchr_horn_2',
      },
      {
        index: 3,
        name: '终极防线',
        icon: 'skchr_horn_3',
      },
    ],
    recommended: 2,
    alt: 3,
    note: '10发弹药高额物法混合溅射，回转灵活且自动下不因过载扣血暴毙',
    variants: [
      {
        context: '极限高频炮击（注意扣血）',
        skill: 3,
      },
    ],
  },
  黑: {
    skills: [
      {
        index: 1,
        name: '强弩',
        icon: 'skchr_shwaz_1',
      },
      {
        index: 2,
        name: '暮眼锐瞳',
        icon: 'skchr_shwaz_2',
      },
      {
        index: 3,
        name: '战术的终结',
        icon: 'skchr_shwaz_3',
      },
    ],
    recommended: 3,
    alt: 2,
    note: '直线高倍率100%破甲点杀重甲领袖，摆在直道输出极稳',
  },
  煌: {
    skills: [
      {
        index: 1,
        name: '强力击·γ型',
        icon: 'skcom_powerstrike_3',
      },
      {
        index: 2,
        name: '链锯延伸模块',
        icon: 'skchr_huang_2',
      },
      {
        index: 3,
        name: '沸腾爆裂',
        icon: 'skchr_huang_3',
      },
    ],
    recommended: 2,
    note: '暖机后永续加攻防与射程，地面最稳挂机群卫',
  },
  灰烬: {
    skills: [
      {
        index: 1,
        name: '支援射击',
        icon: 'skchr_ash_1',
      },
      {
        index: 2,
        name: '突击战术',
        icon: 'skchr_ash_2',
      },
      {
        index: 3,
        name: '攻坚榴弹',
        icon: 'skchr_ash_3',
      },
    ],
    recommended: 2,
    alt: 1,
    note: '落地晕眩瞬间倾泻31发高倍率弹药秒杀精英；纯长线挂机可选1技永续二连',
  },
  缄默德克萨斯: {
    skills: [
      {
        index: 1,
        name: '细雨无声',
        icon: 'skchr_texas2_1',
      },
      {
        index: 2,
        name: '阵雨连绵',
        icon: 'skchr_texas2_2',
      },
      {
        index: 3,
        name: '剑雨滂沱',
        icon: 'skchr_texas2_3',
      },
    ],
    recommended: 3,
    alt: 2,
    note: '落地群体法伤连环眩晕控场，快活救火、打断与清杂首选',
    variants: [
      {
        context: '削法抗单切高血目标',
        skill: 2,
      },
    ],
  },
  假日威龙陈: {
    skills: [
      {
        index: 1,
        name: '高压冲击',
        icon: 'skchr_chen2_1',
      },
      {
        index: 2,
        name: '“堇青之夜”',
        icon: 'skchr_chen2_2',
      },
      {
        index: 3,
        name: '“假日风暴”',
        icon: 'skchr_chen2_3',
      },
    ],
    recommended: 3,
    alt: 1,
    note: '大范围高伤减速减防真群攻，弹药制压制怪海与Boss依然顶级',
  },
  结城理: {
    skills: [
      {
        index: 1,
        name: '俄耳甫斯的竖琴',
        icon: 'skchr_makoto_1',
      },
      {
        index: 2,
        name: '塔纳托斯的囚锁',
        icon: 'skchr_makoto_2',
      },
      {
        index: 3,
        name: '开辟明日的剑刃',
        icon: 'skchr_makoto_3',
      },
    ],
    recommended: 3,
    alt: 2,
    note: '高攻速四目标弱点伤害并兼具致命换形态保命，综合上限最高',
  },
  凯尔希: {
    skills: [
      {
        index: 1,
        name: '指令：结构加固',
        icon: 'skchr_kalts_1',
      },
      {
        index: 2,
        name: '指令：战术协同',
        icon: 'skchr_kalts_2',
      },
      {
        index: 3,
        name: '指令：熔毁',
        icon: 'skchr_kalts_3',
      },
    ],
    recommended: 3,
    alt: 2,
    note: '19技力超快回转Mon3tr高防高额真实伤害，专治高双抗领袖',
    variants: [
      {
        context: '常驻群攻清杂不掉血',
        skill: 2,
      },
    ],
  },
  '凯尔希·思衡托': {
    skills: [
      {
        index: 1,
        name: '应急肃正防线',
        icon: 'skchr_kalts2_1',
      },
      {
        index: 2,
        name: '保护性拒止',
        icon: 'skchr_kalts2_2',
      },
      {
        index: 3,
        name: '破梏重生',
        icon: 'skchr_kalts2_3',
      },
    ],
    recommended: 2,
    alt: 3,
    note: '扩大范围射出医疗单元打350%范围真伤+5秒停顿+群奶，全自动攻奶控一体神技',
  },
  刻俄柏: {
    skills: [
      {
        index: 1,
        name: '“很冰的斧”',
        icon: 'skchr_cerber_1',
      },
      {
        index: 2,
        name: '“很热的刀”',
        icon: 'skchr_cerber_2',
      },
      {
        index: 3,
        name: '“很重的枪”',
        icon: 'skchr_cerber_3',
      },
    ],
    recommended: 2,
    note: '高攻速锁高防目标附带按防御比例额外法伤，融化重甲Boss专精解',
  },
  傀影: {
    skills: [
      {
        index: 1,
        name: '暗夜魅影',
        icon: 'skchr_phatom_1',
      },
      {
        index: 2,
        name: '血色乐章',
        icon: 'skchr_phatom_2',
      },
      {
        index: 3,
        name: '夜幕突袭',
        icon: 'skchr_phatom_3',
      },
    ],
    recommended: 2,
    alt: 3,
    note: '落地高额叠层攻刃切脆皮精英；需落地群控救场可选3技',
  },
  莱伊: {
    skills: [
      {
        index: 1,
        name: '脱身矢',
        icon: 'skchr_ray_1',
      },
      {
        index: 2,
        name: '广域警觉',
        icon: 'skchr_ray_2',
      },
      {
        index: 3,
        name: '“得见光芒”',
        icon: 'skchr_ray_3',
      },
    ],
    recommended: 3,
    alt: 2,
    note: '大范围高倍率束缚点杀，击倒返技力循环流畅；长线免操可选2技永续',
  },
  林: {
    skills: [
      {
        index: 1,
        name: '玲珑',
        icon: 'skchr_lin_1',
      },
      {
        index: 2,
        name: '荫庇',
        icon: 'skchr_lin_2',
      },
      {
        index: 3,
        name: '流光乍裂',
        icon: 'skchr_lin_3',
      },
    ],
    recommended: 3,
    note: '大范围高伤群法配高阈值琉璃璧炸盾连发，高台抗压清场一体',
  },
  令: {
    skills: [
      {
        index: 1,
        name: '重进酒',
        icon: 'skchr_ling_1',
      },
      {
        index: 2,
        name: '笑鸣瑟',
        icon: 'skchr_ling_2',
      },
      {
        index: 3,
        name: '宁作吾',
        icon: 'skchr_ling_3',
      },
    ],
    recommended: 3,
    alt: 2,
    note: '合成大龙高攻防带每0.5秒范围法伤光环，地面单核抗线清场极强',
  },
  琳琅诗怀雅: {
    skills: [
      {
        index: 1,
        name: '仗义疏财',
        icon: 'skchr_swire2_1',
      },
      {
        index: 2,
        name: '“见面礼”',
        icon: 'skchr_swire2_2',
      },
      {
        index: 3,
        name: '千金一掷',
        icon: 'skchr_swire2_3',
      },
    ],
    recommended: 2,
    alt: 3,
    note: '自动铺设香槟炸弹减速补伤不卡手；3技在自动下不会主动关技能爆金币',
  },
  麦哲伦: {
    skills: [
      {
        index: 1,
        name: '高效制冷模块',
        icon: 'skchr_mgllan_1',
      },
      {
        index: 2,
        name: '激光开采模块',
        icon: 'skchr_mgllan_2',
      },
      {
        index: 3,
        name: '武装打击模块',
        icon: 'skchr_mgllan_3',
      },
    ],
    recommended: 3,
    alt: 1,
    note: '远程无人机大范围物理群攻；需高频群体束缚控场可改1技',
  },
  玛露西尔: {
    skills: [
      {
        index: 1,
        name: '才女的实力',
        icon: 'skchr_marcil_1',
      },
      {
        index: 2,
        name: '召唤使魔',
        icon: 'skchr_marcil_2',
      },
      {
        index: 3,
        name: '爆破魔法',
        icon: 'skchr_marcil_3',
      },
    ],
    recommended: 2,
    alt: 3,
    note: '卫戍专属自动逻辑可二段升级使魔，永续超远群法停顿，自选法核首选',
  },
  谬因: {
    skills: [
      {
        index: 1,
        name: '连续映射',
        icon: 'skchr_aphris_1',
      },
      {
        index: 2,
        name: '临界瞬爆',
        icon: 'skchr_aphris_2',
      },
      {
        index: 3,
        name: '混沌的本质',
        icon: 'skchr_aphris_3',
      },
    ],
    recommended: 3,
    alt: 1,
    note: '高攻速停顿配合中继器折射高额追加法伤；免操作挂机可选1技永续',
  },
  莫菲丝: {
    skills: [
      {
        index: 1,
        name: '群星高高挂',
        icon: 'skchr_morphs_1',
      },
      {
        index: 2,
        name: '闹钟静悄悄',
        icon: 'skchr_morphs_2',
      },
      {
        index: 3,
        name: '美梦无尽时',
        icon: 'skchr_morphs_3',
      },
    ],
    recommended: 2,
    alt: 3,
    note: '高攻高攻速四目标法伤配卡尔顿沉睡联动；需大范围铺召唤物爆破可选3技',
  },
  莫斯提马: {
    skills: [
      {
        index: 1,
        name: '攻击力强化·γ型',
        icon: 'skcom_atk_up_3',
      },
      {
        index: 2,
        name: '荒时之锁',
        icon: 'skchr_mostma_2',
      },
      {
        index: 3,
        name: '序时之匙',
        icon: 'skchr_mostma_3',
      },
    ],
    recommended: 3,
    alt: 2,
    note: '大范围高伤法术波纹带强力全场减速控场；短轴硬控眩晕可选2技',
  },
  娜仁图亚: {
    skills: [
      {
        index: 1,
        name: '旋刃',
        icon: 'skchr_narant_1',
      },
      {
        index: 2,
        name: '恶魇',
        icon: 'skchr_narant_2',
      },
      {
        index: 3,
        name: '吞日',
        icon: 'skchr_narant_3',
      },
    ],
    recommended: 3,
    alt: 1,
    note: '三投射物高伤覆盖加近身停顿；纯挂机弹射清杂可选1技切换永续',
  },
  娜斯提: {
    skills: [
      {
        index: 1,
        name: '“拱卫”',
        icon: 'skchr_nasti_1',
      },
      {
        index: 2,
        name: '“执行”',
        icon: 'skchr_nasti_2',
      },
      {
        index: 3,
        name: '栖脚地',
        icon: 'skchr_nasti_3',
      },
    ],
    recommended: 1,
    alt: 3,
    note: '高攻防群攻并为身前干员加阻挡与防御，自动作战比高台造地形更稳',
  },
  能天使: {
    skills: [
      {
        index: 1,
        name: '冲锋模式',
        icon: 'skchr_angel_1',
      },
      {
        index: 2,
        name: '扫射模式',
        icon: 'skchr_angel_2',
      },
      {
        index: 3,
        name: '过载模式',
        icon: 'skchr_angel_3',
      },
    ],
    recommended: 3,
    alt: 1,
    note: '自动开启五连射极吃攻击力与【精准】【奥术】类乘区加成',
  },
  年: {
    skills: [
      {
        index: 1,
        name: '锡灼',
        icon: 'skchr_nian_1',
      },
      {
        index: 2,
        name: '铜印',
        icon: 'skchr_nian_2',
      },
      {
        index: 3,
        name: '铁御',
        icon: 'skchr_nian_3',
      },
    ],
    recommended: 2,
    alt: 3,
    note: '高防阻挡+1配受击法伤沉默3秒，单顶特殊机制怪海极稳；拐队友阻挡选3技',
  },
  泥岩: {
    skills: [
      {
        index: 1,
        name: '防御力强化·γ型',
        icon: 'skcom_def_up_3',
      },
      {
        index: 2,
        name: '岩崩锤',
        icon: 'skchr_mudrok_2',
      },
      {
        index: 3,
        name: '秽壤的血脉',
        icon: 'skchr_mudrok_3',
      },
    ],
    recommended: 2,
    alt: 3,
    note: '5技力受回自动转圈回血群伤，抗群怪海续航极稳；打大波精英读秒无敌选3技',
    variants: [
      {
        context: '无敌读秒眩晕抗精英',
        skill: 3,
      },
    ],
  },
  麒麟R夜刀: {
    skills: [
      {
        index: 1,
        name: '鬼人化',
        icon: 'skchr_yato2_1',
      },
      {
        index: 2,
        name: '乱舞',
        icon: 'skchr_yato2_2',
      },
      {
        index: 3,
        name: '空中回旋乱舞',
        icon: 'skchr_yato2_3',
      },
    ],
    recommended: 2,
    alt: 3,
    note: '落地16段高伤锁敌乱舞单切Boss极稳；对空穿透群怪可选3技',
  },
  琴柳: {
    skills: [
      {
        index: 1,
        name: '支援号令·γ型',
        icon: 'skcom_assist_cost_3',
      },
      {
        index: 2,
        name: '信仰传承',
        icon: 'skchr_sleach_2',
      },
      {
        index: 3,
        name: '光辉旗帜',
        icon: 'skchr_sleach_3',
      },
    ],
    recommended: 3,
    alt: 2,
    note: '短轴投旗眩晕并挂周围停顿与25%脆弱增伤，团队增幅上限高',
  },
  珊比: {
    skills: [
      {
        index: 1,
        name: '“还不走？”',
        icon: 'skchr_thumpy_1',
      },
      {
        index: 2,
        name: '“慢慢走~”',
        icon: 'skchr_thumpy_2',
      },
      {
        index: 3,
        name: '“不准走！”',
        icon: 'skchr_thumpy_3',
      },
    ],
    recommended: 3,
    alt: 2,
    note: '阻挡+2高防群攻并铺传送带聚怪持续物伤；短轴减速补伤可选2技',
  },
  闪灵: {
    skills: [
      {
        index: 1,
        name: '信条',
        icon: 'skchr_shining_1',
      },
      {
        index: 2,
        name: '自动掩护',
        icon: 'skchr_shining_2',
      },
      {
        index: 3,
        name: '教条力场',
        icon: 'skchr_shining_3',
      },
    ],
    recommended: 2,
    alt: 3,
    note: '7技力自动充能套盾加防，日常保T平滑；对抗极高物理Boss开3技教条力场',
  },
  圣约送葬人: {
    skills: [
      {
        index: 1,
        name: '遗嘱执行',
        icon: 'skchr_excu2_1',
      },
      {
        index: 2,
        name: '近身铳斗',
        icon: 'skchr_excu2_2',
      },
      {
        index: 3,
        name: '圣约决裁',
        icon: 'skchr_excu2_3',
      },
    ],
    recommended: 3,
    alt: 1,
    note: '16发高倍率散弹范围爆发并翻倍回血，前排轰炸压制力极强',
  },
  弑君者: {
    skills: [
      {
        index: 1,
        name: '尘烟蔽目',
        icon: 'skchr_crosly_1',
      },
      {
        index: 2,
        name: '硝烟震爆',
        icon: 'skchr_crosly_2',
      },
      {
        index: 3,
        name: '烽烟行刑场',
        icon: 'skchr_crosly_3',
      },
    ],
    recommended: 3,
    alt: 1,
    note: '落地隐匿范围群晕高伤切入，不吃仇恨稳定打控制爆发',
  },
  死芒: {
    skills: [
      {
        index: 1,
        name: '噩愿',
        icon: 'skchr_necras_1',
      },
      {
        index: 2,
        name: '折朽',
        icon: 'skchr_necras_2',
      },
      {
        index: 3,
        name: '冠死以冕',
        icon: 'skchr_necras_3',
      },
    ],
    recommended: 3,
    alt: 2,
    note: '短轴650%范围法伤爆发并持续升级专属精英仆役抗线',
  },
  司霆惊蛰: {
    skills: [
      {
        index: 1,
        name: '浩气长存',
        icon: 'skchr_leizi2_1',
      },
      {
        index: 2,
        name: '正霆摄威',
        icon: 'skchr_leizi2_2',
      },
      {
        index: 3,
        name: '天地通明',
        icon: 'skchr_leizi2_3',
      },
    ],
    recommended: 3,
    alt: 2,
    note: '大范围物伤加反弹电流持续法伤控场，混伤清场效率高',
  },
  塑心: {
    skills: [
      {
        index: 1,
        name: '“黄金的狂喜”',
        icon: 'skchr_cello_1',
      },
      {
        index: 2,
        name: '“安魂的弥撒”',
        icon: 'skchr_cello_2',
      },
      {
        index: 3,
        name: '“自由的探戈”',
        icon: 'skchr_cello_3',
      },
    ],
    recommended: 3,
    alt: 2,
    note: '扩大范围高频触发凋亡爆发并拐队友攻防血，元素辅助核心',
  },
  提丰: {
    skills: [
      {
        index: 1,
        name: '迅捷打击·γ型',
        icon: 'skcom_quickattack_3',
      },
      {
        index: 2,
        name: '冰原秩序',
        icon: 'skchr_typhon_2',
      },
      {
        index: 3,
        name: '“永恒狩猎”',
        icon: 'skchr_typhon_3',
      },
    ],
    recommended: 2,
    alt: 3,
    note: '二次开启后永续双箭眩晕，全自动清杂控场超省心；纯锁Boss攻坚可换3技',
    variants: [
      {
        context: '锁定重甲领袖攻坚',
        skill: 3,
      },
    ],
  },
  缇缇: {
    skills: [
      {
        index: 1,
        name: '缓蚀',
        icon: 'skchr_titi_1',
      },
      {
        index: 2,
        name: '封护',
        icon: 'skchr_titi_2',
      },
      {
        index: 3,
        name: '旧日绽放',
        icon: 'skchr_titi_3',
      },
    ],
    recommended: 3,
    note: '双目标高频沉睡并结算睡醒/击倒高额法伤，控杀一体',
  },
  推进之王: {
    skills: [
      {
        index: 1,
        name: '冲锋号令·γ型',
        icon: 'skcom_charge_cost_3',
      },
      {
        index: 2,
        name: '跃空锤',
        icon: 'skchr_siege_2',
      },
      {
        index: 3,
        name: '碎颅击',
        icon: 'skchr_siege_3',
      },
    ],
    recommended: 2,
    alt: 3,
    note: '自动充能四周群伤不卡手；需高倍率物理眩晕抗精英可选3技',
  },
  望: {
    skills: [
      {
        index: 1,
        name: '取势',
        icon: 'skchr_wang_1',
      },
      {
        index: 2,
        name: '连星',
        icon: 'skchr_wang_2',
      },
      {
        index: 3,
        name: '天下劫',
        icon: 'skchr_wang_3',
      },
    ],
    recommended: 2,
    alt: 3,
    note: '自动补棋连线高伤减速清道中极稳；大范围瞬间铺棋决战爆发选3技',
  },
  维什戴尔: {
    skills: [
      {
        index: 1,
        name: '定点清算',
        icon: 'skchr_wisdel_1',
      },
      {
        index: 2,
        name: '饱和复仇',
        icon: 'skchr_wisdel_2',
      },
      {
        index: 3,
        name: '爆裂黎明',
        icon: 'skchr_wisdel_3',
      },
    ],
    recommended: 3,
    note: '自动召唤魂灵之影配6发核弹全屏轰炸眩晕，自选物理输出天花板',
  },
  星熊: {
    skills: [
      {
        index: 1,
        name: '战意',
        icon: 'skchr_hsguma_1',
      },
      {
        index: 2,
        name: '荆棘',
        icon: 'skchr_hsguma_2',
      },
      {
        index: 3,
        name: '力之锯',
        icon: 'skchr_hsguma_3',
      },
    ],
    recommended: 2,
    alt: 3,
    note: '被动常驻加防反伤无需技力启动；高压波次需主动群攻加防选3技',
  },
  信仰搅拌机: {
    skills: [
      {
        index: 1,
        name: '铳骑主考官',
        icon: 'skchr_rmixer_1',
      },
      {
        index: 2,
        name: '八臂电锯侠',
        icon: 'skchr_rmixer_2',
      },
      {
        index: 3,
        name: '退休前布道',
        icon: 'skchr_rmixer_3',
      },
    ],
    recommended: 2,
    alt: 3,
    note: '45发弹药高攻防并带免死抵挡，正面硬扛高压领袖极肉',
  },
  新约能天使: {
    skills: [
      {
        index: 1,
        name: '天空大扫除',
        icon: 'skchr_angel2_1',
      },
      {
        index: 2,
        name: '开火成瘾症',
        icon: 'skchr_angel2_2',
      },
      {
        index: 3,
        name: '使命必达！',
        icon: 'skchr_angel2_3',
      },
    ],
    recommended: 2,
    alt: 3,
    note: '高额双人屏障与超高射速爆发清场；需空投再部署队友支援可选3技',
  },
  焰狐龙梓兰: {
    skills: [
      {
        index: 1,
        name: '刚射',
        icon: 'skchr_orchd2_1',
      },
      {
        index: 2,
        name: '飞翔瞪射',
        icon: 'skchr_orchd2_2',
      },
      {
        index: 3,
        name: '龙之箭',
        icon: 'skchr_orchd2_3',
      },
    ],
    recommended: 2,
    alt: 1,
    note: '落地即放且三充能起飞多段群射，爆发密度极高；短轴5技力连射眩晕可选1技',
  },
  焰影苇草: {
    skills: [
      {
        index: 1,
        name: '迅捷打击·γ型',
        icon: 'skcom_quickattack_3',
      },
      {
        index: 2,
        name: '枯荣共息',
        icon: 'skchr_reed2_2',
      },
      {
        index: 3,
        name: '生命火种',
        icon: 'skchr_reed2_3',
      },
    ],
    recommended: 3,
    alt: 2,
    note: '群体法伤灼痕连环爆破带群奶，清怪海神技；保双前排贴脸融化Boss可选2技',
    variants: [
      {
        context: '双前排火球贴脸攻坚',
        skill: 2,
      },
    ],
  },
  伊芙利特: {
    skills: [
      {
        index: 1,
        name: '狂热',
        icon: 'skchr_ifrit_1',
      },
      {
        index: 2,
        name: '炎爆',
        icon: 'skchr_ifrit_2',
      },
      {
        index: 3,
        name: '灼地',
        icon: 'skchr_ifrit_3',
      },
    ],
    recommended: 2,
    alt: 3,
    note: '自动充能炎爆高频减防灼烧不掉血；守单格重甲死路可选3技灼地减法抗',
  },
  伊内丝: {
    skills: [
      {
        index: 1,
        name: '淬影突袭',
        icon: 'skchr_ines_1',
      },
      {
        index: 2,
        name: '暗夜无明',
        icon: 'skchr_ines_2',
      },
      {
        index: 3,
        name: '独影归途',
        icon: 'skchr_ines_3',
      },
    ],
    recommended: 2,
    note: '自回隐匿扩距偷攻速并常态反隐束缚，全自动不离场（3技首次部署会自动撤退）',
  },
  银灰: {
    skills: [
      {
        index: 1,
        name: '强力击·γ型',
        icon: 'skcom_powerstrike_3',
      },
      {
        index: 2,
        name: '雪境生存法则',
        icon: 'skchr_svrash_2',
      },
      {
        index: 3,
        name: '真银斩',
        icon: 'skchr_svrash_3',
      },
    ],
    recommended: 3,
    alt: 2,
    note: '真银斩大范围五目标反隐爆发；缺纯肉盾单守小路可切2技回血抗线',
  },
  予愿安洁莉娜: {
    skills: [
      {
        index: 1,
        name: '极速送达',
        icon: 'skchr_aglna2_1',
      },
      {
        index: 2,
        name: '重力自定义',
        icon: 'skchr_aglna2_2',
      },
      {
        index: 3,
        name: '酸橙的心事',
        icon: 'skchr_aglna2_3',
      },
    ],
    recommended: 3,
    alt: 2,
    note: '起飞扩距三目标高倍率物伤加对空特攻，覆盖面与输出俱佳',
  },
  早露: {
    skills: [
      {
        index: 1,
        name: '攻击力强化·γ型',
        icon: 'skcom_atk_up_3',
      },
      {
        index: 2,
        name: '分裂射击',
        icon: 'skchr_poca_2',
      },
      {
        index: 3,
        name: '雪崩击',
        icon: 'skchr_poca_3',
      },
    ],
    recommended: 3,
    note: '短轴锁定三名最重敌人持续束缚高伤，针对高重精英与领袖利器',
  },
  斩业星熊: {
    skills: [
      {
        index: 1,
        name: '恶业苦果',
        icon: 'skchr_hsgma2_1',
      },
      {
        index: 2,
        name: '无始无明',
        icon: 'skchr_hsgma2_2',
      },
      {
        index: 3,
        name: '地狱变相',
        icon: 'skchr_hsgma2_3',
      },
    ],
    recommended: 2,
    alt: 3,
    note: '7技力攻回自动旋盾群法停顿自回血，挂机极稳；决战高攻双打选3技',
  },
  止颂: {
    skills: [
      {
        index: 1,
        name: '强力击·γ型',
        icon: 'skcom_powerstrike_3',
      },
      {
        index: 2,
        name: '虔修对决',
        icon: 'skchr_lessng_2',
      },
      {
        index: 3,
        name: '苦修破誓',
        icon: 'skchr_lessng_3',
      },
    ],
    recommended: 3,
    alt: 2,
    note: '高血免控解控并对阻挡目标高倍率重击，对抗控制型敌人稳健',
  },
  左乐: {
    skills: [
      {
        index: 1,
        name: '破虏',
        icon: 'skchr_zuole_1',
      },
      {
        index: 2,
        name: '行险',
        icon: 'skchr_zuole_2',
      },
      {
        index: 3,
        name: '佑序有炎',
        icon: 'skchr_zuole_3',
      },
    ],
    recommended: 3,
    alt: 2,
    note: '七连范围高伤末击长晕并刷满自身高额屏障，单路攻防一体',
  },
  '领主·Sharp': {
    skills: [
      {
        index: 1,
        name: '沉默的爆发',
        icon: 'skchr_sharp2_1',
      },
    ],
    substituteSkill: 1,
    recommended: 1,
    note: '唯一技能，开启后高攻高攻速双目标远程不衰减（作替补时同样锁定1技）',
  },
  Mechanist: {
    skills: [
      {
        index: 1,
        name: '结构稳定',
        icon: 'skchr_acfend_1',
      },
      {
        index: 2,
        name: '不变性原理',
        icon: 'skchr_acfend_2',
      },
      {
        index: 3,
        name: '应力倒置',
        icon: 'skchr_acfend_3',
      },
    ],
    substituteSkill: 3,
    recommended: 3,
    alt: 2,
    note: '自选推荐3技阻挡+1高防带范围法伤；作替补出战时系统同样锁定3技',
    wikiPage: 'Mechanist(卫戍协议)',
  },
  Misery: {
    skills: [
      {
        index: 1,
        name: '物理的服从',
        icon: 'skchr_acspec_1',
      },
      {
        index: 2,
        name: '战争的恭顺',
        icon: 'skchr_acspec_2',
      },
      {
        index: 3,
        name: '空间的归依',
        icon: 'skchr_acspec_3',
      },
    ],
    substituteSkill: 3,
    recommended: 3,
    alt: 2,
    note: '自选推荐3技落地范围伤聚怪停顿；作替补出战时系统同样锁定3技',
    wikiPage: 'Misery(卫戍协议)',
  },
  Pith: {
    skills: [
      {
        index: 1,
        name: '“书我所书”',
        icon: 'skchr_accast_1',
      },
      {
        index: 2,
        name: '“为我所为”',
        icon: 'skchr_accast_2',
      },
      {
        index: 3,
        name: '“驭我所驭”',
        icon: 'skchr_accast_3',
      },
    ],
    substituteSkill: 3,
    recommended: 3,
    alt: 2,
    note: '自选推荐3技双目标高攻速群法；法系队拐术师可选2技（作替补锁定3技）',
    wikiPage: 'Pith(卫戍协议)',
  },
  Raidian: {
    skills: [
      {
        index: 1,
        name: '双声',
        icon: 'skchr_acsupo_1',
      },
      {
        index: 2,
        name: '三形',
        icon: 'skchr_acsupo_2',
      },
      {
        index: 3,
        name: '信号跃动',
        icon: 'skchr_acsupo_3',
      },
    ],
    substituteSkill: 3,
    recommended: 3,
    alt: 2,
    note: '自选推荐3技大范围挂20%脆弱与虚弱；补多目标停顿可选2技（作替补锁定3技）',
    wikiPage: 'Raidian(卫戍协议)',
  },
  Sharp: {
    skills: [
      {
        index: 1,
        name: '快刀',
        icon: 'skchr_acguad_1',
      },
      {
        index: 2,
        name: '亮剑',
        icon: 'skchr_acguad_2',
      },
      {
        index: 3,
        name: '力战不竭',
        icon: 'skchr_acguad_3',
      },
    ],
    substituteSkill: 3,
    recommended: 3,
    alt: 1,
    note: '自选推荐3技叠攻锁血硬刚精英；作替补出战时系统同样锁定3技',
    wikiPage: 'Sharp(卫戍协议)',
  },
  Stormeye: {
    skills: [
      {
        index: 1,
        name: '破空',
        icon: 'skchr_acnipe_1',
      },
      {
        index: 2,
        name: '心手合一',
        icon: 'skchr_acnipe_2',
      },
      {
        index: 3,
        name: '旋臂',
        icon: 'skchr_acnipe_3',
      },
    ],
    substituteSkill: 3,
    recommended: 3,
    alt: 2,
    note: '自选推荐3技三目标二连击高爆发；长线免操可选2技永续（作替补锁定3技）',
    wikiPage: 'Stormeye(卫戍协议)',
  },
  Touch: {
    skills: [
      {
        index: 1,
        name: '慨赠',
        icon: 'skchr_acmedc_1',
      },
      {
        index: 2,
        name: '宛如天启',
        icon: 'skchr_acmedc_2',
      },
      {
        index: 3,
        name: '恳切福音',
        icon: 'skchr_acmedc_3',
      },
    ],
    substituteSkill: 3,
    recommended: 2,
    alt: 3,
    note: '自选推荐2技快初动双奶并拐医疗攻击；大范围残血救急选3技（作替补锁定3技）',
    wikiPage: 'Touch(卫戍协议)',
  },
  郁金香: {
    skills: [
      {
        index: 1,
        name: '钻心',
        icon: 'skchr_acpion_1',
      },
      {
        index: 2,
        name: '迅瞬',
        icon: 'skchr_acpion_2',
      },
      {
        index: 3,
        name: '只余芬芳',
        icon: 'skchr_acpion_3',
      },
    ],
    substituteSkill: 3,
    recommended: 3,
    alt: 2,
    note: '自选推荐3技短轴八连斩无视50%防御；作替补出战时系统同样锁定3技',
    wikiPage: '郁金香(卫戍协议)',
  },
  '预备干员-近卫': {
    skills: [
      {
        index: 1,
        name: '攻击力强化·α型',
        icon: 'skcom_atk_up_1',
      },
      {
        index: 2,
        name: '攻击力强化·β型',
        icon: 'skcom_atk_up_2',
      },
      {
        index: 3,
        name: '攻击力强化·γ型',
        icon: 'skcom_atk_up_3',
      },
    ],
    substituteSkill: 3,
    recommended: 3,
    note: '仅作为未持有干员替补登场，系统固定携带3技「攻击力强化·γ型」',
    wikiPage: '预备干员-近卫(卫戍协议)',
  },
  '预备干员-术师': {
    skills: [
      {
        index: 1,
        name: '战术咏唱·α型',
        icon: 'skcom_magic_rage_1',
      },
      {
        index: 2,
        name: '战术咏唱·β型',
        icon: 'skcom_magic_rage_2',
      },
      {
        index: 3,
        name: '战术咏唱·γ型',
        icon: 'skcom_magic_rage_3',
      },
    ],
    substituteSkill: 3,
    recommended: 3,
    note: '仅作为未持有干员替补登场，系统固定携带3技「战术咏唱·γ型」',
    wikiPage: '预备干员-术师(卫戍协议)',
  },
  '预备干员-先锋': {
    skills: [
      {
        index: 1,
        name: '冲锋号令·α型',
        icon: 'skcom_charge_cost_1',
      },
      {
        index: 2,
        name: '冲锋号令·β型',
        icon: 'skcom_charge_cost_2',
      },
      {
        index: 3,
        name: '冲锋号令·γ型',
        icon: 'skcom_charge_cost_3',
      },
    ],
    substituteSkill: 3,
    recommended: 3,
    note: '仅作为未持有干员替补登场，系统固定携带3技「冲锋号令·γ型」',
    wikiPage: '预备干员-先锋(卫戍协议)',
  },
  '预备干员-重装': {
    skills: [
      {
        index: 1,
        name: '防御力强化·α型',
        icon: 'skcom_def_up_1',
      },
      {
        index: 2,
        name: '防御力强化·β型',
        icon: 'skcom_def_up_2',
      },
      {
        index: 3,
        name: '防御力强化·γ型',
        icon: 'skcom_def_up_3',
      },
    ],
    substituteSkill: 3,
    recommended: 3,
    note: '仅作为未持有干员替补登场，系统固定携带3技「防御力强化·γ型」',
    wikiPage: '预备干员-重装(卫戍协议)',
  },
};
