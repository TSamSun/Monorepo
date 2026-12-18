import { createServerFeature } from '@payloadcms/richtext-lexical'

/**
 * 为 Lexical 编辑器注册媒体选择工具栏按钮（客户端实现见 MediaPickerFeatureClient）。
 * 复用与 Markdown 编辑器相同的 MediaPicker 抽屉。
 */
export const MediaPickerFeature = createServerFeature({
  key: 'mediaPicker',
  feature: () => ({
    ClientFeature: '/components/MediaPickerFeatureClient#MediaPickerFeatureClient',
    clientFeatureProps: {},
  }),
})
