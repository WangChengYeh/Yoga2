// Preserve the unedited 8 x 8 blocks. Transfer only luminance on the 4:2:0
// head atlas so shared chroma blocks never bleed into neighbouring skin.
// Inputs are the old JPEG, a candidate JPEG with the same tables and one
// byte per block in row order. Only marked blocks come from the candidate.
#include <cstdio>
#include <cstring>
#include <jpeglib.h>

int main(int argc, char **argv) {
    if (argc != 4) return 1;
    jpeg_error_mgr err;
    jpeg_decompress_struct src[2]{};
    jvirt_barray_ptr *blocks[2];
    for (int i = 0; i < 2; ++i) {
        FILE *file = std::fopen(argv[i + 1], "rb");
        if (!file) return 2;
        auto &s = src[i];
        s.err = jpeg_std_error(&err);
        jpeg_create_decompress(&s);
        jpeg_stdio_src(&s, file);
        jpeg_read_header(&s, TRUE);
        const bool head = s.image_width == 4096 && s.image_height == 4096;
        if (!head && (s.image_width != 3960 || s.image_height != 3960)) return 3;
        if (s.num_components != 3 || s.jpeg_color_space != JCS_YCbCr) return 3;
        for (int c = 0; c < 3; ++c) {
            const int scale = head && c == 0 ? 2 : 1;
            if (s.comp_info[c].h_samp_factor != scale ||
                s.comp_info[c].v_samp_factor != scale) return 3;
        }
        blocks[i] = jpeg_read_coefficients(&s);
        std::fclose(file);
    }
    auto &a = src[0], &b = src[1];
    if (a.image_width != b.image_width || a.image_height != b.image_height) return 3;
    const int planes = a.max_h_samp_factor == 2 ? 1 : 3;
    FILE *mask = std::fopen(argv[3], "rb");
    if (!mask) return 4;
    for (int c = 0; c < planes; ++c) {
        const auto &in = a.comp_info[c], &paint = b.comp_info[c];
        if (std::memcmp(in.quant_table->quantval, paint.quant_table->quantval,
                        sizeof(in.quant_table->quantval))) return 5;
        std::rewind(mask);
        for (JDIMENSION y = 0; y < in.height_in_blocks; ++y) {
            auto dest = a.mem->access_virt_barray((j_common_ptr)&a, blocks[0][c], y, 1, TRUE)[0];
            auto source = b.mem->access_virt_barray((j_common_ptr)&b, blocks[1][c], y, 1, FALSE)[0];
            for (JDIMENSION x = 0; x < in.width_in_blocks; ++x) {
                int edit = std::fgetc(mask);
                if (edit == 1) std::memcpy(dest[x], source[x], sizeof(JBLOCK));
                else if (edit != 0) return 6;
            }
        }
        if (std::fgetc(mask) != EOF) return 7;
    }
    std::fclose(mask);
    jpeg_compress_struct out{};
    out.err = jpeg_std_error(&err);
    jpeg_create_compress(&out);
    jpeg_stdio_dest(&out, stdout);
    jpeg_copy_critical_parameters(&a, &out);
    out.optimize_coding = TRUE;
    jpeg_write_coefficients(&out, blocks[0]);
    jpeg_finish_compress(&out);
    jpeg_destroy_compress(&out);
    for (auto &s : src) jpeg_destroy_decompress(&s);
}
