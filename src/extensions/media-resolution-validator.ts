import {
    createValidatorExtension,
    type ValidatorExtensionCanValidateFunction,
    type CreateValidatorExtensionOptions,
    type ValidatorExtensionValidateFunction,
} from './common/createValidatorExtension.js';
import { isFile, isFileEntry, isImageFile, isVideoFile } from '../utils/test.js';
import { getMediaSize } from '../utils/media.js';

export interface MediaResolutionValidatorOptions extends CreateValidatorExtensionOptions {
    /** Min media width. Defaults to `1` */
    minWidth?: number;

    /** Max media width. Defaults to `Infinity` */
    maxWidth?: number;

    /** Min media height. Defaults to `1` */
    minHeight?: number;

    /** Max media height. Defaults to `Infinity` */
    maxHeight?: number;

    /** Min media resolution. Defaults to `1` */
    minResolution?: number;

    /** Max media resolution. Defaults to `Infinity` */
    maxResolution?: number;

    /** Min aspect ratio. Defaults to `0` */
    minAspectRatio?: number;

    /** Max aspect ratio. Defaults to `Infinity` */
    maxAspectRatio?: number;

    /**
     * Function used to convert pixels (resolution) to natural resolution. Defaults to `(pixels) => Math.round(pixels / 1000000)`
     */
    toNaturalResolution?: (pixels: number) => string;

    /**
     * Function used to convert numeric aspect ratio (1.777) to a natural aspect ratio (16:9). Defaults to `(aspectRatio) => `
     */
    toNaturalAspectRatio?: (
        aspectRatio: number,
        aspectRatioMap: { [ratio: number]: string }
    ) => string;
}

const Ratios = <[number, string][]>[
    [1, '1:1'],
    [0.5, '1:2'],
    [16 / 9, '16:9'],
    [16 / 10, '16:10'],
    [21 / 9, '21:9'],
    [3 / 2, '3:2'],
    [4 / 3, '4:3'],
    [5 / 4, '5:4'],
    [1.85, '1.85:1'],
    [2.39, '2.39:1'],
];

const AspectRatioMap = Ratios.reduce(
    (map, [ratio, label]) => {
        map[ratio] = label;
        const [a, b] = label.split(':');
        map[1 / ratio] = `${b}:${a}`;
        return map;
    },
    <{ [ratio: number]: string }>{}
);

function toNaturalResolution(pixels: number) {
    return `${Math.round(pixels / 1000000)}`;
}

function toNaturalAspectRatio(
    aspectRatio: number,
    aspectRatioMap: { [ratio: number]: string }
): string {
    const label = aspectRatioMap[aspectRatio];
    if (!label) {
        if (aspectRatio % 1 == 0) {
            return `${aspectRatio}:1`;
        }
        return aspectRatio.toPrecision(2);
    }
    return label;
}

export const MediaResolutionValidator = createValidatorExtension({
    name: 'MediaResolutionValidator',
    props: {
        toNaturalResolution,
        toNaturalAspectRatio,
    } as MediaResolutionValidatorOptions,
    factory: ({ props, didSetProps }, { updateEntry }) => {
        let hasWidthLimitation = false;
        let hasHeightLimitation = false;
        let hasResolutionLimitation = false;
        let hasAspectRatioLimitation = false;
        let hasLimitation = false;

        didSetProps(
            ({
                minWidth = 1,
                maxWidth = Infinity,
                minHeight = 1,
                maxHeight = Infinity,
                minResolution = 1,
                maxResolution = Infinity,
                minAspectRatio = 0,
                maxAspectRatio = Infinity,
            }: MediaResolutionValidatorOptions) => {
                hasWidthLimitation = minWidth > 0 || maxWidth < Infinity;
                hasHeightLimitation = minHeight > 0 || maxHeight < Infinity;
                hasResolutionLimitation = minResolution > 0 || maxResolution < Infinity;
                hasAspectRatioLimitation = minAspectRatio > 0 || maxAspectRatio < Infinity;
                hasLimitation =
                    hasWidthLimitation ||
                    hasHeightLimitation ||
                    hasResolutionLimitation ||
                    hasAspectRatioLimitation;
            }
        );

        const validateEntry: ValidatorExtensionValidateFunction = async (entry) => {
            // all good!
            if (!isFileEntry(entry) || !isFile(entry.file)) {
                return null;
            }

            // get metadata
            const { file } = entry;

            // no need to validate
            if (!hasLimitation) {
                return null;
            }

            // get media size so we can check it against the requirements
            const mediaSize = await getMediaSize(file);

            // media size is null when we can't read the file
            if (mediaSize === null) {
                return {
                    code: 'VALIDATION_MEDIA_SIZE_UNAVAILABLE',
                };
            }

            // update entry metadata
            updateEntry(entry, {
                meta: {
                    size: mediaSize,
                },
            });

            const { width, height } = mediaSize;
            const {
                minWidth,
                maxWidth,
                minHeight,
                maxHeight,
                minResolution,
                maxResolution,
                minAspectRatio,
                maxAspectRatio,
                toNaturalResolution,
                toNaturalAspectRatio,
            } = props;

            if (hasWidthLimitation && (width < minWidth || width > maxWidth)) {
                const isTooSmall = width < minWidth;
                const isTooLarge = width > maxWidth;
                const isOutsideRange = minWidth > 1 && maxWidth < Infinity;

                if (isOutsideRange) {
                    return {
                        code:
                            minWidth === maxWidth
                                ? 'VALIDATION_MEDIA_WIDTH_MISMATCH'
                                : 'VALIDATION_MEDIA_WIDTH_RANGE_MISMATCH',
                        values: {
                            minWidth,
                            minWidthUnit: 'unitPixels',
                            maxWidth,
                            maxWidthUnit: 'unitPixels',
                        },
                    };
                }

                if (isTooSmall) {
                    return {
                        code: 'VALIDATION_MEDIA_WIDTH_UNDERFLOW',
                        values: { minWidth, minWidthUnit: 'unitPixels' },
                    };
                }

                if (isTooLarge) {
                    return {
                        code: 'VALIDATION_MEDIA_WIDTH_OVERFLOW',
                        values: { maxWidth, maxWidthUnit: 'unitPixels' },
                    };
                }
            }

            if (hasHeightLimitation && (height < minHeight || height > maxHeight)) {
                const isTooSmall = height < minHeight;
                const isTooLarge = height > maxHeight;
                const isOutsideRange = minHeight > 1 && maxHeight < Infinity;

                if (isOutsideRange) {
                    return {
                        code:
                            minHeight === maxHeight
                                ? 'VALIDATION_MEDIA_HEIGHT_MISMATCH'
                                : 'VALIDATION_MEDIA_HEIGHT_RANGE_MISMATCH',
                        values: {
                            minHeight,
                            minHeightUnit: 'unitPixels',
                            maxHeight,
                            maxHeightUnit: 'unitPixels',
                        },
                    };
                }

                if (isTooSmall) {
                    return {
                        code: 'VALIDATION_MEDIA_HEIGHT_UNDERFLOW',
                        values: { minHeight, minHeightUnit: 'unitPixels' },
                    };
                }

                if (isTooLarge) {
                    return {
                        code: 'VALIDATION_MEDIA_HEIGHT_OVERFLOW',
                        values: { maxHeight, maxHeightUnit: 'unitPixels' },
                    };
                }
            }

            const resolution = width * height;
            if (
                hasResolutionLimitation &&
                (resolution < minResolution || resolution > maxResolution)
            ) {
                const isTooSmall = resolution < minResolution;
                const isTooLarge = resolution > maxResolution;
                const isOutsideRange = minResolution > 1 && maxResolution < Infinity;

                if (isOutsideRange) {
                    return {
                        code:
                            minResolution === maxResolution
                                ? 'VALIDATION_MEDIA_RESOLUTION_MISMATCH'
                                : 'VALIDATION_MEDIA_RESOLUTION_RANGE_MISMATCH',
                        values: {
                            minResolution: toNaturalResolution(minResolution),
                            maxResolution: toNaturalResolution(maxResolution),
                        },
                    };
                }

                if (isTooSmall) {
                    return {
                        code: 'VALIDATION_MEDIA_RESOLUTION_UNDERFLOW',
                        values: { minResolution: toNaturalResolution(minResolution) },
                    };
                }

                if (isTooLarge) {
                    return {
                        code: 'VALIDATION_MEDIA_RESOLUTION_OVERFLOW',
                        values: { maxResolution: toNaturalResolution(maxResolution) },
                    };
                }
            }

            const aspectRatio = width / height;
            if (
                hasAspectRatioLimitation &&
                (aspectRatio < minAspectRatio || aspectRatio > maxAspectRatio)
            ) {
                const isTooSmall = aspectRatio < minAspectRatio;
                const isTooLarge = aspectRatio > maxAspectRatio;
                const isOutsideRange = minAspectRatio > 0 && maxAspectRatio < Infinity;

                if (isOutsideRange) {
                    return {
                        code:
                            minAspectRatio === maxAspectRatio
                                ? 'VALIDATION_MEDIA_ASPECT_RATIO_MISMATCH'
                                : 'VALIDATION_MEDIA_ASPECT_RATIO_RANGE_MISMATCH',
                        values: {
                            minAspectRatio: toNaturalAspectRatio(minAspectRatio, AspectRatioMap),
                            maxAspectRatio: toNaturalAspectRatio(maxAspectRatio, AspectRatioMap),
                        },
                    };
                }

                if (isTooSmall) {
                    return {
                        code: 'VALIDATION_MEDIA_ASPECT_RATIO_UNDERFLOW',
                        values: {
                            minAspectRati: toNaturalAspectRatio(minAspectRatio, AspectRatioMap),
                        },
                    };
                }

                if (isTooLarge) {
                    return {
                        code: 'VALIDATION_MEDIA_ASPECT_RATIO_OVERFLOW',
                        values: {
                            maxAspectRatio: toNaturalAspectRatio(maxAspectRatio, AspectRatioMap),
                        },
                    };
                }
            }

            // all good!
            return null;
        };

        const canValidateEntry: ValidatorExtensionCanValidateFunction = (entry) => {
            return isFileEntry(entry) && (isImageFile(entry.file) || isVideoFile(entry.file));
        };

        return {
            validateEntry,
            canValidateEntry,
        };
    },
});

declare module '../index.js' {
    interface FilePondElement {
        MediaResolutionValidator: MediaResolutionValidatorOptions;
    }
    interface DefineFilePondOptions {
        MediaResolutionValidator?: MediaResolutionValidatorOptions;
    }
}
